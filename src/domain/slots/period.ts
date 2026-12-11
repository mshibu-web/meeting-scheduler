import {
  isValidDate,
  isValidTime,
  isWeekend,
  listDates,
  MAX_LISTED_DATES,
} from "../datetime/jst";
import { isHoliday } from "../datetime/holidays";
import { isValidTimeRange, type TimeRange } from "./settings";

/**
 * 面談期間と、実施日に使う時間帯。
 * 日付は "2027-01-18"、時刻は "14:00" の形で、未入力は空文字。
 * 時間帯は追加する日に使い、指定したときだけ既存の実施日にも使う。
 */
export type Period = TimeRange & {
  from: string;
  to: string;
  skipWeekends: boolean;
  /** 日本の祝日（振替休日・国民の休日を含む）を除くか */
  skipHolidays: boolean;
};

export type PeriodErrorCode =
  | "missing-date"
  | "end-before-start"
  | "too-long"
  | "no-days"
  | "missing-time"
  | "end-not-after-start-time";

type ReflectResult<T> =
  | {
      /** 反映した後の実施日（日付順） */
      days: T[];
      /** 期間から外れたため、取り除いた実施日 */
      removed: T[];
      /** 期間内に残る既存の実施日（時間帯を使う前の設定） */
      kept: T[];
    }
  | { error: PeriodErrorCode };

/**
 * 実施日を、面談期間に合わせる。
 * 期間内の実施日は残し、足りない日は createDay で作る。excludedDates の日は足さない。
 * applyTimesToAll なら、残す日の開始・終了時刻も時間帯に合わせる（除外時間は変えない）。
 */
export function reflectPeriod<T extends TimeRange & { date: string }>(
  days: readonly T[],
  period: Period,
  excludedDates: readonly string[],
  createDay: (date: string) => T,
  { applyTimesToAll = false } = {},
): ReflectResult<T> {
  const error = findPeriodError(period);
  if (error) return { error };

  const dates = listDates(period.from, period.to, period);
  const kept = days.filter(({ date }) => dates.includes(date));
  const keptDates = kept.map(({ date }) => date);
  const added = dates
    .filter((date) => !keptDates.includes(date))
    .filter((date) => !excludedDates.includes(date))
    .map(createDay);
  if (kept.length + added.length === 0) return { error: "no-days" };

  const keptDays = applyTimesToAll ? applyTimes(kept, period) : kept;
  return {
    days: sortByDate([...keptDays, ...added]),
    removed: days.filter(({ date }) => !dates.includes(date)),
    kept,
  };
}

/** 実施日の開始・終了時刻を、時間帯に合わせる。除外時間などは変えない。 */
export function applyTimes<T extends TimeRange>(
  days: readonly T[],
  { startTime, endTime }: TimeRange,
): T[] {
  return days.map((day) => ({ ...day, startTime, endTime }));
}

/** 開始・終了時刻が、時間帯と異なる実施日。 */
export function findDaysWithOtherTimes<T extends TimeRange>(
  days: readonly T[],
  times: TimeRange,
): T[] {
  return days.filter(
    ({ startTime, endTime }) =>
      startTime !== times.startTime || endTime !== times.endTime,
  );
}

/**
 * 保存済みの実施日から、面談期間と、期間内で実施しない日を求める。
 * 土日・祝日は、実施日に1日もなければ「除く」とする（実施日がなければ、どちらも除く）。
 * 時間帯は最も多い組み合わせとし、同数なら早い日のものにする。実施日がなければ defaultTimes を使う。
 */
export function inferPeriod(
  days: readonly (TimeRange & { date: string })[],
  defaultTimes: TimeRange,
): { period: Period; excludedDates: string[] } {
  const sorted = sortByDate([...days]);
  const dates = sorted.map(({ date }) => date);
  const period = {
    from: dates.at(0) ?? "",
    to: dates.at(-1) ?? "",
    skipWeekends: !dates.some(isWeekend),
    skipHolidays: !dates.some(isHoliday),
    ...findMostCommonTimes(sorted, defaultTimes),
  };
  const excludedDates = listDates(period.from, period.to, period).filter(
    (date) => !dates.includes(date),
  );
  return { period, excludedDates };
}

export function sortByDate<T extends { date: string }>(days: T[]): T[] {
  return days.toSorted((a, b) => a.date.localeCompare(b.date));
}

function findPeriodError(period: Period): PeriodErrorCode | null {
  const { from, to } = period;
  if (!isValidDate(from) || !isValidDate(to)) return "missing-date";
  if (to < from) return "end-before-start";
  if (isTooLong(period)) return "too-long";
  if (!isValidTime(period.startTime) || !isValidTime(period.endTime)) {
    return "missing-time";
  }
  return isValidTimeRange(period) ? null : "end-not-after-start-time";
}

/** 一度に扱える日数を超えるか。超えた分は listDates に含まれず、実施日を誤って消してしまう。 */
function isTooLong(period: Period): boolean {
  const dates = listDates(period.from, period.to, period);
  const last = dates.at(-1);
  if (dates.length < MAX_LISTED_DATES || !last) return false;
  return listDates(last, period.to, period).length > 1;
}

/** sortedDays は日付順。Map は最初に現れた順を保つため、同数なら早い日の時間帯になる。 */
function findMostCommonTimes(
  sortedDays: readonly TimeRange[],
  defaultTimes: TimeRange,
): TimeRange {
  const counts = new Map<string, { times: TimeRange; count: number }>();
  for (const { startTime, endTime } of sortedDays) {
    const key = `${startTime}-${endTime}`;
    const entry = counts.get(key) ?? {
      times: { startTime, endTime },
      count: 0,
    };
    counts.set(key, { ...entry, count: entry.count + 1 });
  }
  let best: { times: TimeRange; count: number } | undefined;
  for (const entry of counts.values()) {
    if (!best || entry.count > best.count) best = entry;
  }
  return best?.times ?? defaultTimes;
}
