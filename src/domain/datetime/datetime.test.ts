import { describe, expect, test } from "vitest";
import {
  canConfirmSchedule,
  getAbandonedAutoEndAt,
  getConfirmedAutoEndAt,
  getEndedAt,
  getPurgeAt,
  hasReached,
  isValidAnswerDeadline,
} from "./expiry";
import {
  fromJst,
  isValidDate,
  isValidTime,
  startOfJstDayAfter,
  toJstDate,
  listDates,
  toJstDateTime,
} from "./jst";

function oneMsBefore(instant: Date): Date {
  return new Date(instant.getTime() - 1);
}

describe("日本時間", () => {
  test("日本時間の日時を世界標準時に変換する", () => {
    expect(fromJst("2027-01-18", "14:00").toISOString()).toBe(
      "2027-01-18T05:00:00.000Z",
    );
    expect(fromJst("2027-01-18").toISOString()).toBe(
      "2027-01-17T15:00:00.000Z",
    );
  });

  test("日付は日本時間の0:00で切り替わる", () => {
    const midnight = new Date("2027-01-17T15:00:00Z");
    expect(toJstDate(midnight)).toBe("2027-01-18");
    expect(toJstDate(oneMsBefore(midnight))).toBe("2027-01-17");
  });

  test.each([
    ["月末", "2027-01-31", 1, "2027-02-01"],
    ["年末", "2027-12-31", 1, "2028-01-01"],
    ["うるう年の2月", "2028-02-28", 1, "2028-02-29"],
    ["うるう年でない2月", "2027-02-28", 1, "2027-03-01"],
  ])("%sをまたぐ日数を数える", (_, date, days, expected) => {
    expect(startOfJstDayAfter(fromJst(date, "23:59"), days)).toEqual(
      fromJst(expected),
    );
  });

  test.each(["2027-02-29", "2027-13-01", "2027-00-10", "2027-1-1", "", "今日"])(
    "存在しない日付を拒否する：%s",
    (date) => {
      expect(isValidDate(date)).toBe(false);
      expect(() => fromJst(date)).toThrow(RangeError);
    },
  );

  test.each(["24:00", "12:60", "9:00", "", "12:00:00"])(
    "正しくない時刻を拒否する：%s",
    (time) => {
      expect(isValidTime(time)).toBe(false);
      expect(() => fromJst("2027-01-18", time)).toThrow(RangeError);
    },
  );
});

describe("自動終了と削除（設計書11章）", () => {
  test("確定した案件：1/22の面談なら、1/29に終了し2/28に削除する", () => {
    const autoEndAt = getConfirmedAutoEndAt(fromJst("2027-01-22", "16:40"));
    expect(autoEndAt).toEqual(fromJst("2027-01-29"));
    expect(getPurgeAt(autoEndAt)).toEqual(fromJst("2027-02-28"));
  });

  test("手動終了：1/23 15:00に終了したら、2/22に削除する", () => {
    expect(getPurgeAt(fromJst("2027-01-23", "15:00"))).toEqual(
      fromJst("2027-02-22"),
    );
  });

  test("放置：最後の枠が1/22なら、2/21に終了し3/23に削除する", () => {
    const autoEndAt = getAbandonedAutoEndAt(
      fromJst("2027-01-22", "16:40"),
      fromJst("2026-12-10"),
    );
    expect(autoEndAt).toEqual(fromJst("2027-02-21"));
    expect(getPurgeAt(autoEndAt)).toEqual(fromJst("2027-03-23"));
  });

  test("枠がないまま放置：作成日から30日後に終了する", () => {
    expect(getAbandonedAutoEndAt(null, fromJst("2026-12-10", "09:00"))).toEqual(
      fromJst("2027-01-09"),
    );
  });

  test.each(["00:00", "08:59", "09:00", "23:59"])(
    "面談の時刻が%sでも、終了日は変わらない",
    (time) => {
      // 日本時間9:00は世界標準時の0:00。日付の取り違えが起きやすい。
      expect(getConfirmedAutoEndAt(fromJst("2027-01-22", time))).toEqual(
        fromJst("2027-01-29"),
      );
    },
  );

  test("手動終了の削除日は、自動終了より遅くならない", () => {
    const autoEndAt = getConfirmedAutoEndAt(fromJst("2027-01-22", "16:40"));
    const manual = getPurgeAt(oneMsBefore(autoEndAt));
    expect(manual.getTime()).toBeLessThan(getPurgeAt(autoEndAt).getTime());
  });
});

describe("終了した時点", () => {
  const autoEndAt = fromJst("2027-01-29");

  test("自動終了の0:00ちょうどに終了する", () => {
    expect(getEndedAt(null, autoEndAt, oneMsBefore(autoEndAt))).toBeNull();
    expect(getEndedAt(null, autoEndAt, autoEndAt)).toEqual(autoEndAt);
  });

  test("自動終了の処理が遅れても、本来の時点を返す", () => {
    expect(getEndedAt(null, autoEndAt, fromJst("2027-03-01"))).toEqual(
      autoEndAt,
    );
  });

  test("先に手動終了していれば、その時点を返す", () => {
    const manual = fromJst("2027-01-23", "15:00");
    expect(getEndedAt(manual, autoEndAt, manual)).toEqual(manual);
    expect(getEndedAt(manual, autoEndAt, fromJst("2027-03-01"))).toEqual(
      manual,
    );
  });

  test("自動終了の後に手動終了しても、期限は延びない", () => {
    const manual = fromJst("2027-02-05");
    expect(getEndedAt(manual, autoEndAt, manual)).toEqual(autoEndAt);
  });
});

describe("期限の判定", () => {
  test("期限ちょうどから「達した」とする", () => {
    const limit = fromJst("2027-01-12", "17:00");
    expect(hasReached(limit, oneMsBefore(limit))).toBe(false);
    expect(hasReached(limit, limit)).toBe(true);
  });

  test("最終面談日の7日後になったら、確定できない", () => {
    const lastMeetingAt = fromJst("2027-01-22", "16:40");
    const limit = fromJst("2027-01-29");
    expect(canConfirmSchedule(lastMeetingAt, oneMsBefore(limit))).toBe(true);
    expect(canConfirmSchedule(lastMeetingAt, limit)).toBe(false);
  });

  test("回答締切は、最初の枠より前でなければならない", () => {
    const firstSlotAt = fromJst("2027-01-18", "14:00");
    expect(isValidAnswerDeadline(oneMsBefore(firstSlotAt), firstSlotAt)).toBe(
      true,
    );
    expect(isValidAnswerDeadline(firstSlotAt, firstSlotAt)).toBe(false);
  });
});

describe("日付の一覧", () => {
  test("土日を除ける（月・年をまたぐ場合も）", () => {
    const list = (from: string, to: string, skipWeekends: boolean) =>
      listDates(from, to, { skipWeekends, skipHolidays: false });
    expect(list("2026-12-31", "2027-01-04", false)).toEqual([
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
      "2027-01-03",
      "2027-01-04",
    ]);
    expect(list("2026-12-31", "2027-01-04", true)).toEqual([
      "2026-12-31",
      "2027-01-01",
      "2027-01-04",
    ]);
  });

  test.each([
    ["", "2027-01-04"],
    ["2027-02-30", "2027-03-01"],
    ["2027-01-05", "2027-01-04"],
  ])("正しくない期間なら空になる: %s〜%s", (from, to) => {
    expect(
      listDates(from, to, { skipWeekends: false, skipHolidays: false }),
    ).toEqual([]);
  });

  test("長すぎる期間は、100日で打ち切る", () => {
    expect(
      listDates("2027-01-01", "9999-12-31", {
        skipWeekends: true,
        skipHolidays: false,
      }),
    ).toHaveLength(100);
  });
});

test("日本時間の日時を、入力欄の形にする", () => {
  expect(toJstDateTime(new Date("2027-01-11T15:00:00Z"))).toBe(
    "2027-01-12T00:00",
  );
});
