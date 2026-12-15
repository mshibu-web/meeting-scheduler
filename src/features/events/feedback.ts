import { isBlankRange } from "@/domain/slots/settings";
import { buildTimeline, countSlots } from "@/domain/slots/timeline";
import type { EventSettingsInput } from "./schema";

// 入力を変えた後に、画面に反映されたことを伝える文言。
// 誤りや未入力があるとき、変わっていないときは null を返し、何も表示しない。

type Day = EventSettingsInput["days"][number];

/** 1日分の時刻や除外時間を変えたとき */
export function getDayFeedback(
  before: EventSettingsInput,
  after: EventSettingsInput,
  index: number,
): string | null {
  const day = after.days[index];
  if (toComparable(before.days[index]) === toComparable(day)) return null;
  const slotCount = countDaySlots(after, day);
  return slotCount ? `画面に反映しました（${slotCount}枠）` : null;
}

/** 1日分の時刻を、全日にコピーしたとき */
export function getCopyFeedback(
  after: EventSettingsInput,
  index: number,
): string | null {
  return countDaySlots(after, after.days[index])
    ? `画面の全${after.days.length}日に反映しました`
    : null;
}

/** 面談時間・準備時間・希望時間帯の単位を変えたとき */
export function getMinutesFeedback(after: EventSettingsInput): string | null {
  const counts = after.days.map((day) => countDaySlots(after, day));
  if (counts.includes(null)) return null;
  const total = sum(counts);
  return total > 0 ? `画面に反映しました（合計${total}枠）` : null;
}

/** 面談期間を実施日に反映したとき、実施しない日を戻したとき */
export function getPeriodFeedback(after: EventSettingsInput): string | null {
  const dayCount = after.days.length;
  if (dayCount === 0) return null;
  const counts = after.days.map((day) => countDaySlots(after, day));
  const detail = counts.includes(null) ? "" : `・${sum(counts)}枠`;
  return `画面に反映しました（${dayCount}日間${detail}）`;
}

/** その日の面談枠の数。誤りや未入力があれば null を返す。 */
function countDaySlots(settings: EventSettingsInput, day: Day): number | null {
  const isDuplicated =
    settings.days.filter(({ date }) => date === day.date).length > 1;
  const hasHalfBlankBreak = day.breaks.some(
    (range) =>
      !isBlankRange(range) && (range.startTime === "" || range.endTime === ""),
  );
  const minutes = [
    settings.meetingMinutes,
    settings.bufferMinutes,
    settings.windowMinutes,
  ];
  if (isDuplicated || hasHalfBlankBreak || !minutes.every(isWholeNumber)) {
    return null;
  }
  const timeline = buildTimeline(day, {
    meetingMinutes: Number(settings.meetingMinutes),
    bufferMinutes: Number(settings.bufferMinutes),
    windowMinutes: Number(settings.windowMinutes),
  });
  return timeline && countSlots(timeline);
}

/** 追加しただけで未入力の除外時間は、変更とみなさない。 */
function toComparable(day: Day): string {
  const breaks = day.breaks.filter((range) => !isBlankRange(range));
  return JSON.stringify({ ...day, breaks });
}

function isWholeNumber(value: string): boolean {
  return /^\d+$/.test(value);
}

function sum(counts: (number | null)[]): number {
  return counts.reduce<number>((total, count) => total + (count ?? 0), 0);
}
