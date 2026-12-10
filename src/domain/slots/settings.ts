import { isValidDate, isValidTime } from "../datetime/jst";

/** 日時を設定できる単位（分） */
const TIME_UNIT_MINUTES = 5;

/** 時刻の範囲。日本時間の "14:00" の形で表す。 */
export type TimeRange = { startTime: string; endTime: string };

export type MeetingDay = TimeRange & {
  /** 日本時間の日付（"2027-01-18"） */
  date: string;
  /** 休憩や会議などで面談できない時間帯 */
  breaks: readonly TimeRange[];
};

export type SlotSettings = {
  days: readonly MeetingDay[];
  meetingMinutes: number;
  bufferMinutes: number;
};

export type SlotSettingsErrorCode =
  | "invalid-meeting-minutes"
  | "invalid-buffer-minutes"
  | "invalid-date"
  | "duplicate-date"
  | "invalid-time"
  | "end-not-after-start";

/** dayIndex・breakIndex は、誤りのある実施日・除外時間の位置。 */
export type SlotSettingsError = {
  code: SlotSettingsErrorCode;
  dayIndex?: number;
  breakIndex?: number;
};

/** 設定の誤りをすべて返す。誤りがなければ空の配列を返す。 */
export function findSlotSettingsErrors(
  settings: SlotSettings,
): SlotSettingsError[] {
  const errors: SlotSettingsError[] = [];

  if (!isTimeUnit(settings.meetingMinutes) || settings.meetingMinutes === 0) {
    errors.push({ code: "invalid-meeting-minutes" });
  }
  if (!isTimeUnit(settings.bufferMinutes)) {
    errors.push({ code: "invalid-buffer-minutes" });
  }

  const dates = settings.days.map(({ date }) => date);
  settings.days.forEach((day, dayIndex) => {
    if (!isValidDate(day.date)) {
      errors.push({ code: "invalid-date", dayIndex });
    } else if (dates.indexOf(day.date) !== dayIndex) {
      errors.push({ code: "duplicate-date", dayIndex });
    }

    const dayError = findTimeRangeError(day);
    if (dayError) errors.push({ code: dayError, dayIndex });

    day.breaks.forEach((range, breakIndex) => {
      const breakError = findTimeRangeError(range);
      if (breakError) errors.push({ code: breakError, dayIndex, breakIndex });
    });
  });

  return errors;
}

export function toMinutes(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

function findTimeRangeError({
  startTime,
  endTime,
}: TimeRange): SlotSettingsErrorCode | null {
  if (!isSelectableTime(startTime) || !isSelectableTime(endTime)) {
    return "invalid-time";
  }
  return toMinutes(startTime) < toMinutes(endTime)
    ? null
    : "end-not-after-start";
}

function isSelectableTime(time: string): boolean {
  return isValidTime(time) && isTimeUnit(toMinutes(time));
}

/** 0以上で、設定できる単位の倍数か。 */
export function isTimeUnit(minutes: number): boolean {
  return minutes >= 0 && minutes % TIME_UNIT_MINUTES === 0;
}
