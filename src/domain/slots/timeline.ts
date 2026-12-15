import { toJstDateTime } from "../datetime/jst";
import { generateWindows } from "./generate";
import {
  findSlotSettingsErrors,
  type MeetingDay,
  type SlotSettings,
  type TimeRange,
} from "./settings";

/** 希望時間帯と、その中の面談枠 */
export type TimelineWindow = TimeRange & {
  kind: "window";
  slots: TimeRange[];
};
export type TimelineBreak = TimeRange & { kind: "break" };
export type TimelineItem = TimelineWindow | TimelineBreak;

/**
 * 1日分の希望時間帯（中の面談枠つき）と除外時間を、時刻の順に返す。入力の途中で表示するために使う。
 * 片方でも未入力の除外時間は、まだないものとして扱う。ほかに誤りがあれば null を返す。
 */
export function buildTimeline(
  day: MeetingDay,
  { meetingMinutes, bufferMinutes, windowMinutes }: Omit<SlotSettings, "days">,
): TimelineItem[] | null {
  const breaks = day.breaks.filter(
    ({ startTime, endTime }) => startTime !== "" && endTime !== "",
  );
  const settings = {
    days: [{ ...day, breaks }],
    meetingMinutes,
    bufferMinutes,
    windowMinutes,
  };
  if (findSlotSettingsErrors(settings).length > 0) return null;

  const windows = generateWindows(settings).map((window): TimelineWindow => ({
    kind: "window",
    ...toTimeRange(window),
    slots: window.slots.map(toTimeRange),
  }));
  const breaksInDay = breaks
    .filter((b) => b.startTime < day.endTime && day.startTime < b.endTime)
    .map(({ startTime, endTime }): TimelineBreak => ({
      kind: "break",
      startTime,
      endTime,
    }));
  return [...windows, ...breaksInDay].sort((a, b) =>
    a.startTime.localeCompare(b.startTime),
  );
}

export function countSlots(items: readonly TimelineItem[]): number {
  return items.reduce(
    (total, item) => total + (item.kind === "window" ? item.slots.length : 0),
    0,
  );
}

export function countWindows(items: readonly TimelineItem[]): number {
  return items.filter(({ kind }) => kind === "window").length;
}

function toTimeRange({
  startsAt,
  endsAt,
}: {
  startsAt: Date;
  endsAt: Date;
}): TimeRange {
  return { startTime: toJstTime(startsAt), endTime: toJstTime(endsAt) };
}

function toJstTime(instant: Date): string {
  return toJstDateTime(instant).slice(11);
}
