import { describe, expect, test } from "vitest";
import { fromJst } from "../datetime/jst";
import { generateSlots } from "./generate";
import {
  findBreaksOutsideDay,
  findSlotSettingsErrors,
  type MeetingDay,
  type SlotSettings,
} from "./settings";

const DATE = "2027-01-18";

/** "14:00-14:15" の形を時刻の範囲にする。 */
function range(text: string) {
  const [startTime, endTime] = text.split("-");
  return { startTime, endTime };
}

function day(hours: string, breaks: string[] = [], date = DATE): MeetingDay {
  return { date, ...range(hours), breaks: breaks.map(range) };
}

function settings(
  days: MeetingDay[],
  meetingMinutes = 15,
  bufferMinutes = 5,
  windowMinutes = 60,
): SlotSettings {
  return { days, meetingMinutes, bufferMinutes, windowMinutes };
}

/** 作られた枠を、日本時間の "14:00-14:15" の形で返す。 */
function slotTimes(input: SlotSettings): string[] {
  const format = new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    hour: "2-digit",
    minute: "2-digit",
  });
  return generateSlots(input).map(
    ({ startsAt, endsAt }) =>
      `${format.format(startsAt)}-${format.format(endsAt)}`,
  );
}

describe("面談枠の生成", () => {
  test("要件の設定例：14〜17時・15分・準備5分なら、1日9枠になる（T03）", () => {
    const slots = generateSlots(settings([day("14:00-17:00")]));
    expect(slots).toHaveLength(9);
    expect(slots[0]).toEqual({
      startsAt: fromJst(DATE, "14:00"),
      endsAt: fromJst(DATE, "14:15"),
    });
    expect(slots[8].endsAt).toEqual(fromJst(DATE, "16:55"));
  });

  test("面談の間に準備時間を取る（T05）", () => {
    expect(slotTimes(settings([day("14:00-15:00")], 15, 10))).toEqual([
      "14:00-14:15",
      "14:25-14:40",
    ]);
    expect(slotTimes(settings([day("14:00-14:45")], 15, 0))).toEqual([
      "14:00-14:15",
      "14:15-14:30",
      "14:30-14:45",
    ]);
  });

  test.each([
    [0, ["14:00-14:15", "14:15-14:30", "14:30-14:45", "14:45-15:00"]],
    [5, ["14:00-14:15", "14:20-14:35", "14:40-14:55"]],
    [10, ["14:00-14:15", "14:25-14:40"]],
    [15, ["14:00-14:15", "14:30-14:45"]],
  ])("準備時間%i分を選べる", (bufferMinutes, expected) => {
    const input = settings([day("14:00-15:00")], 15, bufferMinutes);
    expect(findSlotSettingsErrors(input)).toEqual([]);
    expect(slotTimes(input)).toEqual(expected);
  });

  test("準備時間0分でも、除外時間を避け、枠は重ならない", () => {
    const input = settings([day("14:00-15:00", ["14:20-14:40"])], 15, 0);
    expect(slotTimes(input)).toEqual(["14:00-14:15", "14:40-14:55"]);
  });

  test("終了時刻ちょうどに終わる枠は作り、超える枠は作らない", () => {
    expect(slotTimes(settings([day("14:00-14:35")]))).toHaveLength(2);
    expect(slotTimes(settings([day("14:00-14:30")]))).toHaveLength(1);
    expect(slotTimes(settings([day("14:00-14:10")]))).toEqual([]);
  });

  test("除外時間には枠を作らず、終わりから再開する（T04）", () => {
    expect(slotTimes(settings([day("14:00-15:30", ["14:30-15:00"])]))).toEqual([
      "14:00-14:15",
      "15:00-15:15",
    ]);
  });

  test.each([
    ["枠の直後から始まる", ["14:15-14:20"], ["14:00-14:15", "14:20-14:35"]],
    ["枠の途中にある", ["14:05-14:10"], ["14:10-14:25"]],
    ["開始時刻から始まる", ["13:00-14:10"], ["14:10-14:25"]],
    ["終了時刻をまたぐ", ["14:15-16:00"], ["14:00-14:15"]],
    ["重なり合う", ["14:20-14:30", "14:00-14:25"], []],
    ["面談時間帯の外にある", ["12:00-13:00"], ["14:00-14:15", "14:20-14:35"]],
  ])("除外時間が%s場合", (_, breaks, expected) => {
    expect(slotTimes(settings([day("14:00-14:40", breaks)]))).toEqual(expected);
  });

  test("除外時間の後も、前の面談から準備時間を確保する", () => {
    expect(
      slotTimes(settings([day("14:00-15:00", ["14:15-14:20"])], 15, 20)),
    ).toEqual(["14:00-14:15", "14:35-14:50"]);
  });

  test("日付の順に並べ、日ごとの時間帯に従う", () => {
    const slots = generateSlots(
      settings([
        day("10:00-10:15", [], "2027-01-20"),
        day("14:00-14:15", [], "2027-01-18"),
      ]),
    );
    expect(slots.map((slot) => slot.startsAt)).toEqual([
      fromJst("2027-01-18", "14:00"),
      fromJst("2027-01-20", "10:00"),
    ]);
  });

  test("実施日がなければ、枠は0個になる", () => {
    expect(generateSlots(settings([]))).toEqual([]);
  });
});

describe("設定の検査（E02）", () => {
  test("正しい設定には誤りがない", () => {
    expect(
      findSlotSettingsErrors(settings([day("14:00-17:00", ["15:00-15:30"])])),
    ).toEqual([]);
  });

  test.each([0, -15, 12, 7.5, NaN, Infinity])(
    "面談時間%s分は誤り",
    (minutes) => {
      expect(findSlotSettingsErrors(settings([], minutes))).toEqual([
        { code: "invalid-meeting-minutes" },
      ]);
    },
  );

  test.each([-5, 3, NaN])("準備時間%s分は誤り", (minutes) => {
    expect(findSlotSettingsErrors(settings([], 15, minutes))).toEqual([
      { code: "invalid-buffer-minutes" },
    ]);
  });

  test.each([
    ["17:00-14:00", "end-not-after-start", "endTime"],
    ["14:00-14:00", "end-not-after-start", "endTime"],
    ["14:03-17:00", "invalid-time", "startTime"],
    ["14:00-25:00", "invalid-time", "endTime"],
    ["-17:00", "missing-time", "startTime"],
    ["14:00-", "missing-time", "endTime"],
  ])("時間帯 %s は誤り（%s）", (hours, code, field) => {
    expect(findSlotSettingsErrors(settings([day(hours)]))).toEqual([
      { code, field, dayIndex: 0 },
    ]);
    expect(
      findSlotSettingsErrors(
        settings([day("10:00-11:00", ["10:00-10:30", hours])]),
      ),
    ).toEqual([{ code, field, dayIndex: 0, breakIndex: 1 }]);
  });

  test("存在しない日付と、日付の重複を見つける", () => {
    expect(
      findSlotSettingsErrors(
        settings([
          day("14:00-15:00"),
          day("14:00-15:00", [], "2027-02-30"),
          day("16:00-17:00"),
        ]),
      ),
    ).toEqual([
      { code: "invalid-date", dayIndex: 1 },
      { code: "duplicate-date", dayIndex: 2 },
    ]);
  });

  test("誤りのある設定からは、枠を作らない", () => {
    expect(() => generateSlots(settings([day("14:00-17:00")], 0))).toThrow(
      RangeError,
    );
  });
});

describe("開始〜終了の外にかかる除外時間", () => {
  test("内側・境界ちょうどは含めず、一部でも外にかかるものを返す", () => {
    expect(
      findBreaksOutsideDay(
        day("14:00-17:00", [
          "14:00-14:30", // 開始と同じ
          "16:30-17:00", // 終了と同じ
          "13:30-14:30", // 開始の前にかかる
          "16:30-17:30", // 終了の後にかかる
          "12:00-13:00", // すべて外
          "13:00-18:00", // 時間帯を覆う
        ]),
      ),
    ).toEqual([2, 3, 4, 5]);
  });

  test("時刻に誤りや未入力があるものは含めない", () => {
    expect(
      findBreaksOutsideDay(day("14:00-17:00", ["-", "12:00-", "13:00-12:00"])),
    ).toEqual([]);
    expect(findBreaksOutsideDay(day("17:00-14:00", ["12:00-13:00"]))).toEqual(
      [],
    );
  });
});
