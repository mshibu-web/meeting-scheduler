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

/** 希望時間帯の単位（分）として選べる値。初期値は60分。 */
export const WINDOW_MINUTES_OPTIONS = [60, 30] as const;
export const DEFAULT_WINDOW_MINUTES = 60;

/**
 * 保護者が必須の数だけ希望時間帯を選べるか（DB関数 save_event_settings の not_enough_windows と同じ判定）。
 * 時間帯が1つもない（面談枠がない）設定は、枠の数の誤りとして別に扱うため、ここでは問わない。
 */
export function hasEnoughWindows(
  windowCount: number,
  requiredChoices: number,
): boolean {
  return windowCount === 0 || windowCount >= requiredChoices;
}

export type SlotSettings = {
  days: readonly MeetingDay[];
  meetingMinutes: number;
  bufferMinutes: number;
  /** 希望時間帯の単位。面談はこの区切りの中で始まって終わる */
  windowMinutes: number;
};

export type SlotSettingsErrorCode =
  | "invalid-meeting-minutes"
  | "invalid-buffer-minutes"
  | "invalid-window-minutes"
  | "window-shorter-than-meeting"
  | "invalid-date"
  | "duplicate-date"
  | "missing-time"
  | "invalid-time"
  | "end-not-after-start";

type TimeRangeError = {
  code: SlotSettingsErrorCode;
  /** 誤りのある入力欄 */
  field: keyof TimeRange;
};

/** dayIndex・breakIndex は、誤りのある実施日・除外時間の位置。 */
export type SlotSettingsError = {
  code: SlotSettingsErrorCode;
  dayIndex?: number;
  breakIndex?: number;
  field?: keyof TimeRange;
};

/** 設定の誤りをすべて返す。誤りがなければ空の配列を返す。 */
export function findSlotSettingsErrors(
  settings: SlotSettings,
): SlotSettingsError[] {
  const errors: SlotSettingsError[] = [];

  const isValidMeeting =
    isTimeUnit(settings.meetingMinutes) && settings.meetingMinutes !== 0;
  if (!isValidMeeting) {
    errors.push({ code: "invalid-meeting-minutes" });
  }
  if (!isTimeUnit(settings.bufferMinutes)) {
    errors.push({ code: "invalid-buffer-minutes" });
  }
  if (
    !(WINDOW_MINUTES_OPTIONS as readonly number[]).includes(
      settings.windowMinutes,
    )
  ) {
    errors.push({ code: "invalid-window-minutes" });
  } else if (
    isValidMeeting &&
    settings.windowMinutes < settings.meetingMinutes
  ) {
    // 面談が1つも収まらない時間帯ができるため、単位は面談時間以上にする。
    errors.push({ code: "window-shorter-than-meeting" });
  }

  const dates = settings.days.map(({ date }) => date);
  settings.days.forEach((day, dayIndex) => {
    if (!isValidDate(day.date)) {
      errors.push({ code: "invalid-date", dayIndex });
    } else if (dates.indexOf(day.date) !== dayIndex) {
      errors.push({ code: "duplicate-date", dayIndex });
    }

    for (const error of findTimeRangeErrors(day)) {
      errors.push({ ...error, dayIndex });
    }
    day.breaks.forEach((range, breakIndex) => {
      for (const error of findTimeRangeErrors(range)) {
        errors.push({ ...error, dayIndex, breakIndex });
      }
    });
  });

  return errors;
}

export function toMinutes(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

/** 開始・終了とも未入力か（追加しただけで、まだ使っていない欄）。 */
export function isBlankRange({ startTime, endTime }: TimeRange): boolean {
  return startTime === "" && endTime === "";
}

/**
 * 開始〜終了の外に一部でもかかる除外時間の位置。
 * 外にかかる部分は面談枠に影響しないため誤りにはしないが、意図しない設定の可能性がある。
 * 実施日や除外時間の時刻に誤り・未入力があるものは、ほかの表示に任せて含めない。
 */
export function findBreaksOutsideDay(
  day: TimeRange & {
    breaks: readonly TimeRange[];
  },
): number[] {
  if (!isValidTimeRange(day)) return [];
  const start = toMinutes(day.startTime);
  const end = toMinutes(day.endTime);
  return day.breaks.flatMap((range, index) =>
    isValidTimeRange(range) &&
    (toMinutes(range.startTime) < start || toMinutes(range.endTime) > end)
      ? [index]
      : [],
  );
}

/** 開始・終了とも選べる時刻で、開始が終了より前か。 */
export function isValidTimeRange(range: TimeRange): boolean {
  return findTimeRangeErrors(range).length === 0;
}

function findTimeRangeErrors(range: TimeRange): TimeRangeError[] {
  const errors: TimeRangeError[] = [];
  for (const field of ["startTime", "endTime"] as const) {
    if (range[field] === "") {
      errors.push({ code: "missing-time", field });
    } else if (!isSelectableTime(range[field])) {
      errors.push({ code: "invalid-time", field });
    }
  }
  if (
    errors.length === 0 &&
    toMinutes(range.startTime) >= toMinutes(range.endTime)
  ) {
    errors.push({ code: "end-not-after-start", field: "endTime" });
  }
  return errors;
}

function isSelectableTime(time: string): boolean {
  return isValidTime(time) && isTimeUnit(toMinutes(time));
}

/** 0以上で、設定できる単位の倍数か。 */
export function isTimeUnit(minutes: number): boolean {
  return minutes >= 0 && minutes % TIME_UNIT_MINUTES === 0;
}
