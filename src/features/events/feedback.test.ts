import { describe, expect, test } from "vitest";
import {
  getCopyFeedback,
  getDayFeedback,
  getMinutesFeedback,
  getPeriodFeedback,
} from "./feedback";
import type { EventSettingsInput } from "./schema";

type Day = EventSettingsInput["days"][number];

const blank = { startTime: "", endTime: "" };
const day = (changes: Partial<Day> = {}): Day => ({
  date: "2027-01-18",
  startTime: "14:00",
  endTime: "15:00",
  breaks: [],
  ...changes,
});
const settings = (
  days: Day[],
  changes: Partial<EventSettingsInput> = {},
): EventSettingsInput => ({
  title: "",
  className: "",
  plannedChildCount: "",
  answerDeadline: "",
  meetingMinutes: "15",
  bufferMinutes: "5",
  windowMinutes: "60",
  maxChoices: "5",
  requiredChoices: "3",
  days,
  ...changes,
});

describe("1日分を変えたとき", () => {
  const changed = (before: Partial<Day>, after: Partial<Day>) =>
    getDayFeedback(settings([day(before)]), settings([day(after)]), 0);

  test("時刻や除外時間を変えると、その日の枠数を伝える", () => {
    expect(changed({}, { endTime: "16:00" })).toBe("画面に反映しました（6枠）");
    const filled = { startTime: "14:20", endTime: "14:40" };
    expect(changed({ breaks: [blank] }, { breaks: [filled] })).toContain("2枠");
    expect(changed({ breaks: [filled] }, {})).toContain("3枠");
  });

  test("空の除外時間を追加・削除しただけなら、伝えない", () => {
    expect(changed({}, { breaks: [blank] })).toBeNull();
    expect(changed({ breaks: [blank] }, {})).toBeNull();
  });

  test.each([
    ["開始が未入力", { startTime: "" }],
    ["終了が開始より前", { endTime: "13:00" }],
    ["枠が0になる", { endTime: "14:10" }],
    ["日付が未入力", { date: "" }],
    ["除外時間の片方だけ", { breaks: [{ startTime: "14:20", endTime: "" }] }],
    [
      "除外時間の前後が逆",
      { breaks: [{ startTime: "14:40", endTime: "14:20" }] },
    ],
  ])("%sなら、伝えない", (_name, after) => {
    expect(changed({}, after)).toBeNull();
  });

  test("ほかの日と同じ日付なら、伝えない", () => {
    const before = settings([day(), day({ date: "2027-01-19" })]);
    const after = settings([day(), day()]);
    expect(getDayFeedback(before, after, 1)).toBeNull();
  });
});

test("全日にコピーしたときは、日数を伝える", () => {
  const days = [day(), day({ date: "2027-01-19" })];
  expect(getCopyFeedback(settings(days), 0)).toBe("画面の全2日に反映しました");
  const invalid = days.map((d) => ({ ...d, endTime: "" }));
  expect(getCopyFeedback(settings(invalid), 0)).toBeNull();
});

test("面談時間・準備時間・希望時間帯の単位を変えたときは、合計の枠数を伝える", () => {
  const days = [day(), day({ date: "2027-01-19" })];
  const feedback = (changes: Partial<EventSettingsInput>) =>
    getMinutesFeedback(settings(days, changes));
  expect(feedback({ meetingMinutes: "20" })).toBe(
    "画面に反映しました（合計4枠）",
  );
  expect(feedback({ bufferMinutes: "0" })).toContain("合計8枠");
  for (const value of ["", "1", "abc", "-5", "0", "65"]) {
    expect(feedback({ meetingMinutes: value }), value).toBeNull();
  }
  expect(feedback({ bufferMinutes: "" })).toBeNull();
  // 30分単位では、1つの時間帯に15分の面談が1つだけ入る（準備時間5分のため）。
  expect(feedback({ windowMinutes: "30" })).toContain("合計4枠");
  expect(feedback({ windowMinutes: "45" })).toBeNull();
  expect(feedback({ windowMinutes: "30", meetingMinutes: "45" })).toBeNull();
  expect(getMinutesFeedback(settings([]))).toBeNull();
});

test("期間を反映したときは、日数と合計の枠数を伝える", () => {
  const days = [day(), day({ date: "2027-01-19" })];
  expect(getPeriodFeedback(settings(days))).toBe(
    "画面に反映しました（2日間・6枠）",
  );
  expect(getPeriodFeedback(settings(days, { meetingMinutes: "" }))).toBe(
    "画面に反映しました（2日間）",
  );
  expect(getPeriodFeedback(settings([]))).toBeNull();
});
