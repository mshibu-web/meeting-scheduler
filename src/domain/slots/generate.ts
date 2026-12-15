import { fromJst } from "../datetime/jst";
import {
  findSlotSettingsErrors,
  toMinutes,
  type MeetingDay,
  type SlotSettings,
} from "./settings";

export type Slot = { startsAt: Date; endsAt: Date };

/** 希望時間帯。保護者はこの単位で希望を答え、面談はこの中で始まって終わる。 */
export type ChoiceWindow = {
  startsAt: Date;
  endsAt: Date;
  /** この時間帯に収まる面談枠（時刻の順。1つ以上） */
  slots: Slot[];
};

const MS_PER_MINUTE = 60 * 1000;

/**
 * 設定から希望時間帯と面談枠を作り、日時の早い順に返す。
 * 面談枠が1つも収まらない時間帯（休憩で埋まる・単位に満たない端数）は含めない。
 */
export function generateWindows(settings: SlotSettings): ChoiceWindow[] {
  if (findSlotSettingsErrors(settings).length > 0) {
    throw new RangeError("面談枠の設定に誤りがあります。");
  }
  return settings.days
    .flatMap((day) => generateDayWindows(day, settings))
    .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
}

/** 設定から面談枠だけを作り、日時の早い順に返す。 */
export function generateSlots(settings: SlotSettings): Slot[] {
  return generateWindows(settings).flatMap(({ slots }) => slots);
}

/**
 * 1日分。希望時間帯は、実施日の開始時刻から単位ごとに区切る（最後は終了時刻まで）。
 *
 * 面談枠は、開始時刻から順に「置ける中で最も早い時刻」に置く。置けない理由が
 * 除外時間なら除外時間の終わりへ、時間帯の区切りをまたぐなら区切りの時刻へ進む。
 * 面談の長さはどれも同じため、この置き方で作れる枠の数が最大になる
 * （前の面談が早く終わるほど、後ろに置ける場所は減らない）。
 *
 * 準備時間は面談と面談の間に取る（時間帯の区切りをまたぐ場合も取る）。
 * 除外時間や終了時刻の直前には求めない。
 */
function generateDayWindows(
  day: MeetingDay,
  { meetingMinutes, bufferMinutes, windowMinutes }: SlotSettings,
): ChoiceWindow[] {
  const breaks = day.breaks.map(({ startTime, endTime }) => ({
    start: toMinutes(startTime),
    end: toMinutes(endTime),
  }));
  const dayStart = toMinutes(day.startTime);
  const dayEnd = toMinutes(day.endTime);
  const midnight = fromJst(day.date).getTime();
  const toDate = (minutes: number) =>
    new Date(midnight + minutes * MS_PER_MINUTE);
  /** start を含む時間帯の、始まりと終わり（分） */
  const windowOf = (start: number) => {
    const windowStart =
      dayStart + Math.floor((start - dayStart) / windowMinutes) * windowMinutes;
    return {
      start: windowStart,
      end: Math.min(windowStart + windowMinutes, dayEnd),
    };
  };

  const windows = new Map<number, ChoiceWindow>();
  let start = dayStart;
  while (start + meetingMinutes <= dayEnd) {
    const end = start + meetingMinutes;
    const overlap = breaks.find((b) => b.start < end && start < b.end);
    if (overlap) {
      start = overlap.end;
      continue;
    }
    const window = windowOf(start);
    if (end > window.end) {
      start = window.end;
      continue;
    }
    if (!windows.has(window.start)) {
      windows.set(window.start, {
        startsAt: toDate(window.start),
        endsAt: toDate(window.end),
        slots: [],
      });
    }
    windows
      .get(window.start)!
      .slots.push({ startsAt: toDate(start), endsAt: toDate(end) });
    start = end + bufferMinutes;
  }
  return [...windows.values()];
}
