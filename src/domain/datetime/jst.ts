/**
 * 日本時間の計算。サーバーは世界標準時（UTC）で動くため、実行環境の時刻設定に頼らない。
 * 日付は "2027-01-18"、時刻は "14:00" の形の文字列で扱う。日本には夏時間がなく、常に+9時間。
 */
import { isHoliday } from "./holidays";

const JST_OFFSET_MS = 9 * 60 * 60 * 1000;
/** 一度に並べる日付の上限。入力の誤りで、大量の日付ができるのを防ぐ。 */
export const MAX_LISTED_DATES = 100;

export function isValidDate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  // 2月30日のような存在しない日は、別の日に変わるか無効になる。
  const parsed = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && toUtcDate(parsed) === date;
}

export function isValidTime(time: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
}

/** 日本時間の日付と時刻を、時点（Date）に変換する。 */
export function fromJst(date: string, time = "00:00"): Date {
  if (!isValidDate(date) || !isValidTime(time)) {
    throw new RangeError("日付または時刻の形式が正しくありません。");
  }
  return new Date(`${date}T${time}:00+09:00`);
}

/** その時点の、日本時間での日付を返す。 */
export function toJstDate(instant: Date): string {
  return toUtcDate(new Date(instant.getTime() + JST_OFFSET_MS));
}

/** その時点の日（日本時間）から days 日後の、日本時間0:00を返す。 */
export function startOfJstDayAfter(instant: Date, days: number): Date {
  const midnight = fromJst(toJstDate(instant));
  midnight.setUTCDate(midnight.getUTCDate() + days);
  return midnight;
}

function toUtcDate(instant: Date): string {
  return instant.toISOString().slice(0, 10);
}

/** その時点の、日本時間での日時を "2027-01-18T14:00" の形で返す（入力欄と同じ形）。 */
export function toJstDateTime(instant: Date): string {
  return new Date(instant.getTime() + JST_OFFSET_MS).toISOString().slice(0, 16);
}

/** 開始日から終了日までの日付を返す。日付が正しくないか、順番が逆なら空の配列を返す。 */
export function listDates(
  from: string,
  to: string,
  {
    skipWeekends,
    skipHolidays,
  }: { skipWeekends: boolean; skipHolidays: boolean },
): string[] {
  if (!isValidDate(from) || !isValidDate(to)) return [];
  const dates: string[] = [];
  const day = new Date(`${from}T00:00:00Z`);
  const last = new Date(`${to}T00:00:00Z`);
  while (day <= last && dates.length < MAX_LISTED_DATES) {
    const date = toUtcDate(day);
    const isSkipped =
      (skipWeekends && isWeekend(date)) || (skipHolidays && isHoliday(date));
    if (!isSkipped) dates.push(date);
    day.setUTCDate(day.getUTCDate() + 1);
  }
  return dates;
}

export function isWeekend(date: string): boolean {
  const dayOfWeek = new Date(`${date}T00:00:00Z`).getUTCDay();
  return dayOfWeek === 0 || dayOfWeek === 6;
}

/** 面談枠などを、日本時間の日付ごとにまとめる（並びは保つ）。 */
export function groupByJstDate<T extends { startsAt: Date }>(
  slots: readonly T[],
): { date: string; slots: T[] }[] {
  const groups = new Map<string, T[]>();
  for (const slot of slots) {
    const date = toJstDate(slot.startsAt);
    groups.set(date, [...(groups.get(date) ?? []), slot]);
  }
  return [...groups].map(([date, grouped]) => ({ date, slots: grouped }));
}
