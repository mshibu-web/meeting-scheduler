import { describe, expect, test } from "vitest";
import { buildTimeline, countSlots, countWindows } from "./timeline";

const MINUTES = { meetingMinutes: 15, bufferMinutes: 5, windowMinutes: 60 };

function build(
  breaks: [string, string][],
  minutes = MINUTES,
  endTime = "15:00",
) {
  return buildTimeline(
    {
      date: "2027-01-18",
      startTime: "14:00",
      endTime,
      breaks: breaks.map(([startTime, endTime]) => ({ startTime, endTime })),
    },
    minutes,
  );
}

/** 時間帯は「14:00-15:00[14:00 14:20]」、除外時間は「除外 14:30-14:40」の形にする。 */
function timeline(
  breaks: [string, string][],
  minutes = MINUTES,
  endTime = "15:00",
) {
  return build(breaks, minutes, endTime)?.map((item) =>
    item.kind === "break"
      ? `除外 ${item.startTime}-${item.endTime}`
      : `${item.startTime}-${item.endTime}[${item.slots.map((slot) => slot.startTime).join(" ")}]`,
  );
}

describe("1日分の時刻の一覧", () => {
  test("希望時間帯ごとに面談枠をまとめ、除外時間と時刻の順に並べる", () => {
    expect(timeline([["14:30", "14:40"]])).toEqual([
      "14:00-15:00[14:00 14:40]",
      "除外 14:30-14:40",
    ]);
    expect(timeline([], MINUTES, "16:00")).toEqual([
      "14:00-15:00[14:00 14:20 14:40]",
      "15:00-16:00[15:00 15:20 15:40]",
    ]);
  });

  test("30分単位なら、30分ごとの時間帯になる", () => {
    expect(timeline([], { ...MINUTES, windowMinutes: 30 })).toEqual([
      "14:00-14:30[14:00]",
      "14:30-15:00[14:30]",
    ]);
  });

  test("面談枠の数と、希望時間帯の数", () => {
    const items = build([["14:30", "14:40"]], MINUTES, "16:00") ?? [];
    expect(countSlots(items)).toBe(5);
    expect(countWindows(items)).toBe(2);
  });

  test("未入力や入力途中の除外時間は、ないものとして扱う", () => {
    const without = timeline([]);
    expect(without).toEqual(["14:00-15:00[14:00 14:20 14:40]"]);
    expect(timeline([["", ""]])).toEqual(without);
    expect(timeline([["14:30", ""]])).toEqual(without);
    expect(timeline([["", "14:30"]])).toEqual(without);
  });

  test("面談の時間帯と重ならない除外時間は、並べない", () => {
    expect(
      timeline([
        ["12:00", "14:00"],
        ["15:00", "16:00"],
      ]),
    ).toEqual(timeline([]));
    expect(timeline([["13:00", "14:05"]])).toContain("除外 13:00-14:05");
  });

  test("誤りがあれば null を返す", () => {
    expect(timeline([["14:30", "14:30"]])).toBeUndefined();
    expect(timeline([], { ...MINUTES, meetingMinutes: 0 })).toBeUndefined();
    expect(timeline([], { ...MINUTES, meetingMinutes: NaN })).toBeUndefined();
    expect(timeline([], { ...MINUTES, windowMinutes: 45 })).toBeUndefined();
  });

  test("枠が1つもできない日は、除外時間だけの一覧になる", () => {
    // 60分の面談は、途中に除外時間がある 14:00〜15:00 には収まらない。
    expect(
      timeline([["14:10", "14:20"]], { ...MINUTES, meetingMinutes: 60 }),
    ).toEqual(["除外 14:10-14:20"]);
  });

  test("希望時間帯の単位が面談時間より短い設定は、誤りになる", () => {
    expect(
      timeline([], { ...MINUTES, meetingMinutes: 45, windowMinutes: 30 }),
    ).toBeUndefined();
  });
});
