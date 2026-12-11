import { toJstDateTime } from "../datetime/jst";
import { generateSlots } from "./generate";
import {
  findSlotSettingsErrors,
  type MeetingDay,
  type SlotSettings,
  type TimeRange,
} from "./settings";

export type TimelineItem = TimeRange & { kind: "slot" | "break" };

/**
 * 1日分の面談枠と除外時間を、時刻の順に返す。入力の途中で表示するために使う。
 * 片方でも未入力の除外時間は、まだないものとして扱う。ほかに誤りがあれば null を返す。
 */
export function buildTimeline(
  day: MeetingDay,
  { meetingMinutes, bufferMinutes }: Omit<SlotSettings, "days">,
): TimelineItem[] | null {
  const breaks = day.breaks.filter(
    ({ startTime, endTime }) => startTime !== "" && endTime !== "",
  );
  const settings = {
    days: [{ ...day, breaks }],
    meetingMinutes,
    bufferMinutes,
  };
  if (findSlotSettingsErrors(settings).length > 0) return null;

  const slots = generateSlots(settings).map(({ startsAt, endsAt }) => ({
    kind: "slot" as const,
    startTime: toJstTime(startsAt),
    endTime: toJstTime(endsAt),
  }));
  const breaksInDay = breaks
    .filter((b) => b.startTime < day.endTime && day.startTime < b.endTime)
    .map(({ startTime, endTime }) => ({
      kind: "break" as const,
      startTime,
      endTime,
    }));
  return [...slots, ...breaksInDay].sort((a, b) =>
    a.startTime.localeCompare(b.startTime),
  );
}

export function countSlots(items: readonly TimelineItem[]): number {
  return items.filter(({ kind }) => kind === "slot").length;
}

function toJstTime(instant: Date): string {
  return toJstDateTime(instant).slice(11);
}
