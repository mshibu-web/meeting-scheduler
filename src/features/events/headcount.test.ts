import { expect, test } from "vitest";
import { getNeededSlotCount, parsePlannedChildCount } from "./headcount";

test.each([
  ["予定の方が多い", 25, 23, 25],
  ["登録の方が多い", 25, 27, 27],
  ["予定が未設定", null, 4, 4],
  ["どちらもない", null, 0, 0],
])("必要な枠の数：%s", (_name, planned, registered, expected) => {
  expect(getNeededSlotCount(planned, registered)).toBe(expected);
});

test.each([
  ["1", 1],
  ["100", 100],
  ["", null],
  ["0", null],
  ["-1", null],
  ["101", null],
  ["1.5", null],
  ["abc", null],
])("入力中の予定人数 %j は %j", (value, expected) => {
  expect(parsePlannedChildCount(value)).toBe(expected);
});
