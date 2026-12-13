import { expect, test } from "vitest";
import {
  getNeededSlotCount,
  getSlotDemand,
  parsePlannedChildCount,
} from "./headcount";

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

test("枠の不足は、準備中は予定人数も含め、受付開始後は登録済みの園児数で判定する", () => {
  expect(getSlotDemand("preparing", 25, 23)).toEqual({
    neededCount: 25,
    isStarted: false,
  });
  for (const status of ["collecting", "adjusting"]) {
    expect(getSlotDemand(status, 25, 23)).toEqual({
      neededCount: 23,
      isStarted: true,
    });
  }
  // 確定後・終了後は、園児を追加できないため知らせない。
  expect(getSlotDemand("confirmed", 25, 23)).toBeNull();
  expect(getSlotDemand("ended", 25, 23)).toBeNull();
});
