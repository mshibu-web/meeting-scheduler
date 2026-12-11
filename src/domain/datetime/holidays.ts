import { HOLIDAY_YEARS, HOLIDAYS } from "./holidays.data";

/**
 * 日本の祝日（振替休日・国民の休日を含む）。データは内閣府の公表分（holidays.data.ts）。
 * データがない年の日付は、祝日ではないものとして扱う。
 */
export function getHolidayName(date: string): string | null {
  return Object.hasOwn(HOLIDAYS, date) ? HOLIDAYS[date] : null;
}

export function isHoliday(date: string): boolean {
  return getHolidayName(date) !== null;
}

/** from〜to のうち、祝日データがない年。日付が未入力なら空の配列を返す。 */
export function findYearsWithoutHolidays(
  from: string,
  to: string,
  years: { first: number; last: number } = HOLIDAY_YEARS,
): number[] {
  if (![from, to].every((date) => /^\d{4}-/.test(date))) return [];
  const first = Number(from.slice(0, 4));
  const last = Number(to.slice(0, 4));
  const missing: number[] = [];
  for (let year = first; year <= last; year += 1) {
    if (year < years.first || year > years.last) missing.push(year);
  }
  return missing;
}
