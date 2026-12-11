import { describe, expect, test } from "vitest";
import { addDays, addMonths, listWeeks } from "./calendar";

describe("月の日付の並び", () => {
  test("日曜始まりで、前後の月の部分を空ける", () => {
    // 2027-01-01は金曜日、31日は日曜日
    const weeks = listWeeks("2027-01");
    expect(weeks).toHaveLength(6);
    expect(weeks[0]).toEqual([
      null,
      null,
      null,
      null,
      null,
      "2027-01-01",
      "2027-01-02",
    ]);
    expect(weeks[5]).toEqual([
      "2027-01-31",
      null,
      null,
      null,
      null,
      null,
      null,
    ]);
  });

  test.each([
    ["2028-02", 29], // うるう年
    ["2027-02", 28],
    ["2027-04", 30],
    ["2027-12", 31],
  ])("%s は%i日まで", (month, count) => {
    const dates = listWeeks(month).flat().filter(Boolean);
    expect(dates).toHaveLength(count);
    expect(listWeeks(month).every((week) => week.length === 7)).toBe(true);
  });
});

test.each([
  ["2027-01-31", 1, "2027-02-01"],
  ["2027-01-01", -1, "2026-12-31"],
  ["2028-02-28", 1, "2028-02-29"],
  ["2027-01-18", 7, "2027-01-25"],
  ["9999-12-31", 1, "9999-12-31"],
])("%s の%i日後は %s", (date, days, expected) => {
  expect(addDays(date, days)).toBe(expected);
});

test.each([
  ["2027-12-15", 1, "2028-01-15"],
  ["2027-01-15", -1, "2026-12-15"],
  ["2027-01-31", 1, "2027-02-28"],
  ["2028-03-31", -1, "2028-02-29"],
  ["9999-12-31", 1, "9999-12-31"],
])("%s の%iか月後は %s", (date, months, expected) => {
  expect(addMonths(date, months)).toBe(expected);
});
