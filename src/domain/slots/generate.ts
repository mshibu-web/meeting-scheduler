import { fromJst } from "../datetime/jst";
import {
  findSlotSettingsErrors,
  toMinutes,
  type MeetingDay,
  type SlotSettings,
} from "./settings";

export type Slot = { startsAt: Date; endsAt: Date };

const MS_PER_MINUTE = 60 * 1000;

/** 設定から面談枠を作り、日時の早い順に返す。 */
export function generateSlots(settings: SlotSettings): Slot[] {
  if (findSlotSettingsErrors(settings).length > 0) {
    throw new RangeError("面談枠の設定に誤りがあります。");
  }
  return settings.days
    .flatMap((day) => generateDaySlots(day, settings))
    .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
}

/**
 * 開始時刻から順に枠を並べる。除外時間に重なる場合は、除外時間の終わりから再開する。
 * 準備時間は面談と面談の間に取り、除外時間や終了時刻の直前には求めない。
 */
function generateDaySlots(
  day: MeetingDay,
  { meetingMinutes, bufferMinutes }: SlotSettings,
): Slot[] {
  const breaks = day.breaks.map(({ startTime, endTime }) => ({
    start: toMinutes(startTime),
    end: toMinutes(endTime),
  }));
  const dayEnd = toMinutes(day.endTime);
  const midnight = fromJst(day.date).getTime();
  const slots: Slot[] = [];

  let start = toMinutes(day.startTime);
  while (start + meetingMinutes <= dayEnd) {
    const end = start + meetingMinutes;
    const overlap = breaks.find((b) => b.start < end && start < b.end);
    if (overlap) {
      start = overlap.end;
      continue;
    }
    slots.push({
      startsAt: new Date(midnight + start * MS_PER_MINUTE),
      endsAt: new Date(midnight + end * MS_PER_MINUTE),
    });
    start = end + bufferMinutes;
  }
  return slots;
}
