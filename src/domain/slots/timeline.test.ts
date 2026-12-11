import { describe, expect, test } from "vitest";
import { buildTimeline } from "./timeline";

const MINUTES = { meetingMinutes: 15, bufferMinutes: 5 };

function timeline(breaks: [string, string][], minutes = MINUTES) {
  const items = buildTimeline(
    {
      date: "2027-01-18",
      startTime: "14:00",
      endTime: "15:00",
      breaks: breaks.map(([startTime, endTime]) => ({ startTime, endTime })),
    },
    minutes,
  );
  return items?.map(
    ({ kind, startTime, endTime }) =>
      `${kind === "break" ? "除外 " : ""}${startTime}-${endTime}`,
  );
}

describe("1日分の時刻の一覧", () => {
  test("面談枠と除外時間を、時刻の順に並べる", () => {
    expect(timeline([["14:30", "14:40"]])).toEqual([
      "14:00-14:15",
      "除外 14:30-14:40",
      "14:40-14:55",
    ]);
  });

  test("14:10〜14:20の除外時間は、誤りにならない", () => {
    expect(timeline([["14:10", "14:20"]])).toEqual([
      "除外 14:10-14:20",
      "14:20-14:35",
      "14:40-14:55",
    ]);
  });

  test("未入力や入力途中の除外時間は、ないものとして扱う", () => {
    const without = timeline([]);
    expect(without).toHaveLength(3);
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
  });

  test("枠が1つもできない日は、空の一覧になる", () => {
    expect(timeline([], { ...MINUTES, meetingMinutes: 65 })).toEqual([]);
  });
});
