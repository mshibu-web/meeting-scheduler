import { describe, expect, test } from "vitest";
import { generateSlots, generateWindows } from "./generate";
import {
  findSlotSettingsErrors,
  toMinutes,
  type MeetingDay,
  type SlotSettings,
} from "./settings";

const DATE = "2027-01-18";

function day(hours: string, breaks: string[] = [], date = DATE): MeetingDay {
  const [startTime, endTime] = hours.split("-");
  return {
    date,
    startTime,
    endTime,
    breaks: breaks.map((text) => {
      const [start, end] = text.split("-");
      return { startTime: start, endTime: end };
    }),
  };
}

function settings(
  days: MeetingDay[],
  { meeting = 15, buffer = 5, window = 60 } = {},
): SlotSettings {
  return {
    days,
    meetingMinutes: meeting,
    bufferMinutes: buffer,
    windowMinutes: window,
  };
}

const format = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo",
  hour: "2-digit",
  minute: "2-digit",
});
const time = (instant: Date) => format.format(instant);

/** 時間帯を "14:00-15:00: 14:00-14:15, 14:20-14:35" の形で返す。 */
function describeWindows(input: SlotSettings): string[] {
  return generateWindows(input).map(
    ({ startsAt, endsAt, slots }) =>
      `${time(startsAt)}-${time(endsAt)}: ${slots
        .map((slot) => `${time(slot.startsAt)}-${time(slot.endsAt)}`)
        .join(", ")}`,
  );
}

describe("希望時間帯と面談枠の生成", () => {
  test("60分単位・15分＋準備5分なら、1時間に3枠で、今までと同じ9枠になる", () => {
    expect(describeWindows(settings([day("14:00-17:00")]))).toEqual([
      "14:00-15:00: 14:00-14:15, 14:20-14:35, 14:40-14:55",
      "15:00-16:00: 15:00-15:15, 15:20-15:35, 15:40-15:55",
      "16:00-17:00: 16:00-16:15, 16:20-16:35, 16:40-16:55",
    ]);
  });

  test("面談は時間帯の中で終わる。区切りをまたぐ枠は作らず、区切りの時刻から次を置く", () => {
    // 30分単位：14:20〜14:35 は区切りの 14:30 をまたぐため、14:30 から置く。
    expect(
      describeWindows(settings([day("14:00-15:30")], { window: 30 })),
    ).toEqual([
      "14:00-14:30: 14:00-14:15",
      "14:30-15:00: 14:30-14:45",
      "15:00-15:30: 15:00-15:15",
    ]);
    // 20分＋準備5分・60分単位：14:50〜15:10 はまたぐため、15:00 から置く。
    expect(
      describeWindows(settings([day("14:00-16:00")], { meeting: 20 })),
    ).toEqual([
      "14:00-15:00: 14:00-14:20, 14:25-14:45",
      "15:00-16:00: 15:00-15:20, 15:25-15:45",
    ]);
  });

  test("準備時間は、時間帯の区切りをまたいでも面談と面談の間に取る", () => {
    // 14:40〜14:55 の次は、準備5分の後の 15:00（区切りと同じ）。
    // 準備10分なら、14:25〜14:40 の次は 14:50 だが区切りをまたぐため 15:00。
    expect(
      describeWindows(settings([day("14:00-15:30")], { buffer: 10 })),
    ).toEqual([
      "14:00-15:00: 14:00-14:15, 14:25-14:40",
      "15:00-15:30: 15:00-15:15",
    ]);
    // 面談30分・30分単位・準備5分：区切りの直後に始めると準備時間が取れないため、
    // 1つおきの時間帯にしか枠ができない（空の時間帯は作らない）。
    expect(
      describeWindows(
        settings([day("14:00-16:00")], { meeting: 30, window: 30 }),
      ),
    ).toEqual(["14:00-14:30: 14:00-14:30", "15:00-15:30: 15:00-15:30"]);
    // 準備時間がなければ、すべての時間帯に枠ができる。
    expect(
      generateWindows(
        settings([day("14:00-16:00")], { meeting: 30, buffer: 0, window: 30 }),
      ),
    ).toHaveLength(4);
  });

  test("時間帯の途中の除外時間は、時間帯を分けずに前後へ枠を置く", () => {
    expect(
      describeWindows(settings([day("14:00-15:00", ["14:20-14:30"])])),
    ).toEqual(["14:00-15:00: 14:00-14:15, 14:30-14:45"]);
  });

  test("除外時間で埋まり、枠が1つもない時間帯は含めない", () => {
    expect(
      describeWindows(settings([day("14:00-17:00", ["15:00-16:00"])])).map(
        (text) => text.slice(0, 11),
      ),
    ).toEqual(["14:00-15:00", "16:00-17:00"]);
  });

  test("単位に満たない端数の時間帯は、面談が収まれば残し、実際の範囲で表す", () => {
    expect(describeWindows(settings([day("14:00-15:30")]))).toEqual([
      "14:00-15:00: 14:00-14:15, 14:20-14:35, 14:40-14:55",
      "15:00-15:30: 15:00-15:15",
    ]);
    // 15:00〜15:10 には15分の面談が収まらないため、含めない。
    expect(
      describeWindows(settings([day("14:00-15:10")])).map((text) =>
        text.slice(0, 11),
      ),
    ).toEqual(["14:00-15:00"]);
  });

  test("時間帯は各日の開始時刻から区切る", () => {
    expect(
      describeWindows(settings([day("13:45-15:45")])).map((text) =>
        text.slice(0, 11),
      ),
    ).toEqual(["13:45-14:45", "14:45-15:45"]);
  });

  test("複数の日は、日時の順に並べる", () => {
    const windows = generateWindows(
      settings([
        day("14:00-15:00", [], "2027-01-19"),
        day("14:00-15:00", [], "2027-01-18"),
      ]),
    );
    expect(windows.map((w) => w.startsAt.toISOString())).toEqual([
      "2027-01-18T05:00:00.000Z",
      "2027-01-19T05:00:00.000Z",
    ]);
    expect(generateSlots(settings([day("14:00-15:00")]))).toHaveLength(3);
  });
});

describe("希望時間帯の単位の設定", () => {
  test("60分・30分だけを選べる", () => {
    expect(findSlotSettingsErrors(settings([], { window: 60 }))).toEqual([]);
    expect(findSlotSettingsErrors(settings([], { window: 30 }))).toEqual([]);
    expect(findSlotSettingsErrors(settings([], { window: 45 }))).toEqual([
      { code: "invalid-window-minutes" },
    ]);
  });

  test("単位は面談時間より短くできない（同じ長さは選べる）", () => {
    expect(
      findSlotSettingsErrors(settings([], { meeting: 45, window: 30 })),
    ).toEqual([{ code: "window-shorter-than-meeting" }]);
    expect(
      findSlotSettingsErrors(settings([], { meeting: 30, window: 30 })),
    ).toEqual([]);
    expect(
      findSlotSettingsErrors(settings([], { meeting: 60, window: 60 })),
    ).toEqual([]);
  });

  test("面談時間の誤りがあるときは、単位との比較の誤りを重ねて出さない", () => {
    expect(
      findSlotSettingsErrors(settings([], { meeting: 0, window: 30 })),
    ).toEqual([{ code: "invalid-meeting-minutes" }]);
  });
});

describe("作れる面談枠の数が最大になること", () => {
  /** 5分刻みで置けるすべての置き方を調べた、最大の枠の数。 */
  function maxSlotsByBruteForce(input: SlotSettings): number {
    const { meetingMinutes: m, bufferMinutes: b, windowMinutes: w } = input;
    return input.days.reduce((total, d) => {
      const start = toMinutes(d.startTime);
      const end = toMinutes(d.endTime);
      const breaks = d.breaks.map((r) => [
        toMinutes(r.startTime),
        toMinutes(r.endTime),
      ]);
      const canPlace = (t: number) => {
        const windowEnd = Math.min(
          start + (Math.floor((t - start) / w) + 1) * w,
          end,
        );
        return (
          t + m <= windowEnd && !breaks.some(([bs, be]) => bs < t + m && t < be)
        );
      };
      // best[t]：時刻 t 以降に置ける最大の数（後ろから求める）
      const best = new Map<number, number>();
      for (let t = end; t >= start; t -= 5) {
        const skip = best.get(t + 5) ?? 0;
        const place = canPlace(t) ? 1 + (best.get(t + m + b) ?? 0) : 0;
        best.set(t, Math.max(skip, place));
      }
      return total + (best.get(start) ?? 0);
    }, 0);
  }

  /** 作った枠が、条件をすべて満たすか。 */
  function assertValidSlots(input: SlotSettings) {
    const windows = generateWindows(input);
    const slots = windows.flatMap(({ slots }) => slots);
    for (const window of windows) {
      expect(window.slots.length).toBeGreaterThan(0);
      for (const slot of window.slots) {
        expect(slot.startsAt >= window.startsAt).toBe(true);
        expect(slot.endsAt <= window.endsAt).toBe(true);
      }
    }
    for (let i = 1; i < slots.length; i++) {
      const gap = slots[i].startsAt.getTime() - slots[i - 1].endsAt.getTime();
      if (
        slots[i].startsAt.toDateString() === slots[i - 1].endsAt.toDateString()
      ) {
        expect(gap).toBeGreaterThanOrEqual(input.bufferMinutes * 60 * 1000);
      }
    }
    return slots.length;
  }

  /** 毎回同じ値が出る乱数（テスト専用）。 */
  function createRandom(seed: number): () => number {
    let state = seed;
    return () => {
      state = (state * 1664525 + 1013904223) % 2 ** 32;
      return state / 2 ** 32;
    };
  }

  test("ランダムな500通りの設定で、すべての置き方を調べた最大の数と一致する", () => {
    const random = createRandom(7);
    const pick = <T>(items: readonly T[]) =>
      items[Math.floor(random() * items.length)]!;
    const clock = (minutes: number) =>
      `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

    for (let i = 0; i < 500; i++) {
      const window = pick([30, 60]);
      const meeting = pick(
        [5, 10, 15, 20, 25, 30, 45, 60].filter((m) => m <= window),
      );
      const start = 9 * 60 + pick([0, 5, 15, 30, 45]);
      const end = start + pick([20, 45, 60, 95, 120, 180, 245]);
      const breakStart = start + 5 * Math.floor(random() * ((end - start) / 5));
      const breaks =
        random() < 0.5
          ? []
          : [
              `${clock(breakStart)}-${clock(breakStart + pick([5, 10, 30, 60]))}`,
            ];
      const input = settings([day(`${clock(start)}-${clock(end)}`, breaks)], {
        meeting,
        buffer: pick([0, 5, 10, 15]),
        window,
      });
      expect(assertValidSlots(input)).toBe(maxSlotsByBruteForce(input));
    }
  });
});
