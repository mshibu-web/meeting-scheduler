import { expect, test } from "vitest";
import { groupByJstDate } from "./jst";

test("面談枠を日本時間の日付ごとにまとめる（UTCでは前日でも、日本時間の日付で分ける）", () => {
  const slot = (iso: string) => ({ startsAt: new Date(iso) });
  const groups = groupByJstDate([
    slot("2099-01-19T00:30:00+09:00"),
    slot("2099-01-19T14:00:00+09:00"),
    slot("2099-01-20T09:00:00+09:00"),
  ]);
  expect(groups.map(({ date, slots }) => [date, slots.length])).toEqual([
    ["2099-01-19", 2],
    ["2099-01-20", 1],
  ]);
});
