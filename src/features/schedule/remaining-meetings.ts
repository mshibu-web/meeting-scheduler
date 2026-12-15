import type { ScheduleChild, ScheduleSlot } from "./board";

/** まだ終わっていない面談（終了時刻が現在より後の割り当て）の数。 */
export function countRemainingMeetings(
  children: ScheduleChild[],
  slots: ScheduleSlot[],
  now: Date,
): number {
  const remaining = new Set(
    slots.filter((slot) => slot.endsAt > now).map((slot) => slot.id),
  );
  return children.filter(
    ({ assignment }) => assignment && remaining.has(assignment.slotId),
  ).length;
}
