import { expect, test } from "vitest";
import {
  findYearsWithoutHolidays,
  getHolidayName,
  isHoliday,
} from "./holidays";
import { HOLIDAY_YEARS, HOLIDAYS } from "./holidays.data";
import { listDates } from "./jst";

test("祝日・振替休日・国民の休日を判定し、名称を返す", () => {
  expect(getHolidayName("2027-01-01")).toBe("元日");
  expect(getHolidayName("2027-03-22")).toBe("休日"); // 振替休日
  expect(getHolidayName("2026-09-22")).toBe("休日"); // 国民の休日
  expect(getHolidayName("2027-01-04")).toBeNull();
  expect(isHoliday("2027-11-23")).toBe(true);
  expect(isHoliday("2027-11-24")).toBe(false);
});

test("データがない年や、データにない文字列は祝日にしない", () => {
  expect(isHoliday("2099-01-01")).toBe(false);
  expect(isHoliday("2020-01-01")).toBe(false);
  expect(isHoliday("toString")).toBe(false);
  expect(isHoliday("")).toBe(false);
});

test("データは年の範囲内で、日付の順に並び、1年に15件以上ある", () => {
  const dates = Object.keys(HOLIDAYS);
  expect(dates).toEqual(dates.toSorted());
  for (let year = HOLIDAY_YEARS.first; year <= HOLIDAY_YEARS.last; year += 1) {
    const count = dates.filter((date) => date.startsWith(`${year}-`)).length;
    expect(count, `${year}年`).toBeGreaterThanOrEqual(15);
  }
  expect(dates.every((date) => /^\d{4}-\d{2}-\d{2}$/.test(date))).toBe(true);
});

test("データがない年を、過去・未来とも返す", () => {
  const years = { first: 2025, last: 2027 };
  expect(findYearsWithoutHolidays("2025-12-01", "2027-01-31", years)).toEqual(
    [],
  );
  expect(findYearsWithoutHolidays("2027-12-01", "2028-01-31", years)).toEqual([
    2028,
  ]);
  expect(findYearsWithoutHolidays("2024-12-01", "2025-01-31", years)).toEqual([
    2024,
  ]);
  expect(findYearsWithoutHolidays("", "2028-01-31", years)).toEqual([]);
});

test("祝日を除く指定のときだけ、日付の一覧から祝日を除く", () => {
  // 2027-01-08（金）〜12（火）：11日は成人の日
  expect(
    listDates("2027-01-08", "2027-01-12", {
      skipWeekends: true,
      skipHolidays: true,
    }),
  ).toEqual(["2027-01-08", "2027-01-12"]);
  expect(
    listDates("2027-01-08", "2027-01-12", {
      skipWeekends: true,
      skipHolidays: false,
    }),
  ).toEqual(["2027-01-08", "2027-01-11", "2027-01-12"]);
});
