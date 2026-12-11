import { useState } from "react";
import {
  isValidDate,
  isValidTime,
  listDates,
  MAX_LISTED_DATES,
} from "@/domain/datetime/jst";
import {
  applyTimes,
  findDaysWithOtherTimes,
  inferPeriod,
  reflectPeriod,
  sortByDate,
  type Period,
  type PeriodErrorCode,
} from "@/domain/slots/period";
import { findBreaksOutsideDay, type TimeRange } from "@/domain/slots/settings";
import { findYearsWithoutHolidays } from "@/domain/datetime/holidays";
import type { Day } from "./day-fields";

const ERROR_MESSAGES: Record<PeriodErrorCode, string> = {
  "missing-date": "面談期間の初日と最終日を入力してください。",
  "end-before-start": "最終日は、初日以降の日付にしてください。",
  "too-long": `面談期間が長すぎます。実施日が${MAX_LISTED_DATES}日以内になるようにしてください。`,
  "no-days":
    "この期間には、実施できる日がありません。「土日を除く」「祝日を除く」や「実施しない日」を確認してください。",
  "missing-time": "開始時刻と終了時刻を選んでください。",
  "end-not-after-start-time": "終了時刻は、開始時刻より後にしてください。",
};

/** 実施日がまだないときの時間帯 */
const DEFAULT_TIMES = { startTime: "14:00", endTime: "17:00" };

export type MeetingPeriodState = ReturnType<typeof useMeetingPeriod>;

/**
 * 面談期間と時間帯の入力と、実施日への反映。
 * どちらもDBに保存しないため、開き直したときは保存済みの実施日から求める。
 */
export function useMeetingPeriod(
  days: Day[],
  setDays: (days: Day[]) => void,
  /** 期間を実施日に反映した後や、実施しない日を戻した後に呼ばれる。 */
  onReflected: (days: Day[]) => void,
) {
  const [initial] = useState(() => inferPeriod(days, DEFAULT_TIMES));
  const [period, setPeriod] = useState(initial.period);
  /** 最後に実施日へ反映した期間と時間帯 */
  const [applied, setApplied] = useState(initial.period);
  const [excluded, setExcluded] = useState(() =>
    initial.excludedDates.map((date) => createDay(date, initial.period)),
  );
  const [errorCode, setErrorCode] = useState<PeriodErrorCode>();

  const excludedDates = excluded.map(({ date }) => date);
  const reflectTo = (applyTimesToAll: boolean) =>
    reflectPeriod(
      days,
      period,
      excludedDates,
      (date) => createDay(date, period),
      { applyTimesToAll },
    );
  const result = reflectTo(false);
  /** 時間帯を変えた後に、時刻が変わりうる既存の実施日 */
  const daysToRetime =
    "error" in result || isSameTimes(period, applied)
      ? []
      : findDaysWithOtherTimes(result.kept, period);

  function changePeriod(changes: Partial<Period>) {
    setPeriod({ ...period, ...changes });
    setErrorCode(undefined);
  }

  /**
   * 反映の前に、時間帯を使う日の選択や、取り除く日の確認が必要かを返す。
   * 必要なければ、その場で反映する。
   */
  function requestReflect(): boolean {
    if ("error" in result) {
      setErrorCode(result.error);
      return false;
    }
    if (daysToRetime.length > 0 || result.removed.length > 0) return true;
    reflect();
    return false;
  }

  /** applyTimesToAll なら、既存の実施日の開始・終了時刻も時間帯に合わせる。 */
  function reflect({ applyTimesToAll = false } = {}) {
    const reflected = reflectTo(applyTimesToAll);
    if ("error" in reflected) return;
    setDays(reflected.days);
    setApplied(period);
    setErrorCode(undefined);
    onReflected(reflected.days);
  }

  function exclude(index: number) {
    const day = days[index];
    setDays(days.filter((_, i) => i !== index));
    setExcluded([...excluded.filter(({ date }) => date !== day.date), day]);
  }

  function restore(day: Day) {
    const restored = sortByDate([...days, day]);
    setDays(restored);
    setExcluded(excluded.filter(({ date }) => date !== day.date));
    onReflected(restored);
  }

  // 期間の外にある日や、日付を変えて実施日に戻った日は表示しない。
  const appliedDates = listDates(applied.from, applied.to, applied);
  const visibleExcluded = sortByDate(
    excluded.filter(
      ({ date }) =>
        appliedDates.includes(date) && !days.some((day) => day.date === date),
    ),
  );

  const errorField = errorCode && findErrorField(errorCode, period);
  const errorMessage = errorCode && ERROR_MESSAGES[errorCode];

  return {
    period,
    changePeriod,
    /** 期間や時間帯を変えたのに、まだ実施日へ反映していないか */
    isUnreflected: !isSamePeriod(period, applied),
    undoPeriod: () => changePeriod(applied),
    /** その欄で直してほしい誤り */
    errorOf: (field: keyof Period) =>
      field === errorField ? errorMessage : undefined,
    /** 特定の欄に結び付かない誤り（期間に実施できる日がないなど） */
    generalError: errorField ? undefined : errorMessage,
    removedDays: "error" in result ? [] : result.removed,
    /** 祝日を除くのに、祝日データがない年（その年の祝日は除かれない） */
    yearsWithoutHolidays: period.skipHolidays
      ? findYearsWithoutHolidays(period.from, period.to)
      : [],
    /** すべての実施日に使うと、時刻が変わる既存の実施日（あれば使う日を選んでもらう） */
    daysToRetime,
    /** すべての実施日に使うと、除外時間が開始〜終了の外にかかる実施日 */
    daysWithBreaksOutside: applyTimes(daysToRetime, period).filter(
      (day) => findBreaksOutsideDay(day).length > 0,
    ),
    requestReflect,
    reflect,
    excludedDays: visibleExcluded,
    exclude,
    restore,
  };
}

/** 誤りを表示する、直してほしい欄。どの欄とも言えない誤りは null。 */
function findErrorField(
  code: PeriodErrorCode,
  period: Period,
): keyof Period | null {
  switch (code) {
    case "missing-date":
      return isValidDate(period.from) ? "to" : "from";
    case "end-before-start":
    case "too-long":
      return "to";
    case "missing-time":
      return isValidTime(period.startTime) ? "endTime" : "startTime";
    case "end-not-after-start-time":
      return "endTime";
    case "no-days":
      return null;
  }
}

function createDay(date: string, { startTime, endTime }: TimeRange): Day {
  return { date, startTime, endTime, breaks: [] };
}

function isSamePeriod(a: Period, b: Period): boolean {
  return (
    a.from === b.from &&
    a.to === b.to &&
    a.skipWeekends === b.skipWeekends &&
    a.skipHolidays === b.skipHolidays &&
    isSameTimes(a, b)
  );
}

function isSameTimes(a: TimeRange, b: TimeRange): boolean {
  return a.startTime === b.startTime && a.endTime === b.endTime;
}
