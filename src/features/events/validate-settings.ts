import { hasReached, isValidAnswerDeadline } from "@/domain/datetime/expiry";
import { fromJst, isValidDate, isValidTime } from "@/domain/datetime/jst";
import { generateSlots, type Slot } from "@/domain/slots/generate";
import {
  findSlotSettingsErrors,
  isBlankRange,
  isTimeUnit,
  toMinutes,
  type SlotSettingsError,
  type SlotSettingsErrorCode,
} from "@/domain/slots/settings";
import { eventSettingsSchema, MAX_SLOTS, type EventSettings } from "./schema";

/** 入力欄の位置（"title"、"days.0.date" など）ごとの、誤りの文言。 */
export type SettingsErrors = Record<string, string>;

export type ValidEventSettings = {
  settings: EventSettings;
  answerDeadline: Date;
  slots: Slot[];
};

const SLOT_ERROR_MESSAGES: Record<SlotSettingsErrorCode, string> = {
  "invalid-meeting-minutes": "面談時間は、5分以上の5分単位で入力してください。",
  "invalid-buffer-minutes":
    "準備時間は、0分（なし）または5分単位で入力してください。",
  "invalid-date": "日付を正しく入力してください。",
  "duplicate-date": "同じ日付がほかにもあります。",
  "missing-time": "時刻を選んでください。",
  "invalid-time": "時刻を5分単位で入力してください。",
  "end-not-after-start": "終了時刻は、開始時刻より後にしてください。",
};

/** 面談設定の入力内容を調べ、正しければ面談枠を作って返す。 */
export function validateEventSettings(
  input: unknown,
  now: Date,
): ValidEventSettings | { errors: SettingsErrors } {
  const parsed = eventSettingsSchema.safeParse(input);
  if (!parsed.success) {
    // 同じ入力欄に誤りが複数ある場合は、最初のものを表示する。
    const entries = parsed.error.issues.map(
      (issue) => [issue.path.join("."), issue.message] as const,
    );
    return { errors: Object.fromEntries(entries.reverse()) };
  }

  const settings = parsed.data;
  const errors: SettingsErrors = {};
  if (settings.requiredChoices > settings.maxChoices) {
    errors.requiredChoices = "必須回答数は、最大回答数以下にしてください。";
  }
  for (const error of findSlotSettingsErrors(settings)) {
    if (isOnBlankBreak(error, settings)) continue;
    errors[toPath(error)] = SLOT_ERROR_MESSAGES[error.code];
  }
  const answerDeadline = parseDeadline(settings.answerDeadline);
  if (!answerDeadline) {
    errors.answerDeadline =
      "回答締切は、正しい日時を5分単位で入力してください。";
  } else if (hasReached(answerDeadline, now)) {
    errors.answerDeadline = "回答締切は、現在より後にしてください。";
  }
  if (Object.keys(errors).length > 0 || !answerDeadline) return { errors };

  // 両方とも未入力の除外時間は、保存しない。
  const days = settings.days.map((day) => ({
    ...day,
    breaks: day.breaks.filter((range) => !isBlankRange(range)),
  }));
  const slots = generateSlots({ ...settings, days });
  if (slots.length === 0) {
    errors.days =
      "この設定では面談枠が1つもできません。時間を見直してください。";
  } else if (slots.length > MAX_SLOTS) {
    errors.days = `面談枠は${MAX_SLOTS}個以内にしてください（現在${slots.length}個）。`;
  } else if (!isValidAnswerDeadline(answerDeadline, slots[0].startsAt)) {
    errors.answerDeadline = "回答締切は、最初の面談枠より前にしてください。";
  }
  if (Object.keys(errors).length > 0) return { errors };

  return { settings: { ...settings, days }, answerDeadline, slots };
}

function isOnBlankBreak(
  { dayIndex, breakIndex }: SlotSettingsError,
  { days }: EventSettings,
): boolean {
  if (dayIndex === undefined || breakIndex === undefined) return false;
  return isBlankRange(days[dayIndex].breaks[breakIndex]);
}

function toPath({
  code,
  dayIndex,
  breakIndex,
  field,
}: SlotSettingsError): string {
  if (code === "invalid-meeting-minutes") return "meetingMinutes";
  if (code === "invalid-buffer-minutes") return "bufferMinutes";
  const range = breakIndex === undefined ? "" : `.breaks.${breakIndex}`;
  return `days.${dayIndex}${range}.${field ?? "date"}`;
}

function parseDeadline(value: string): Date | null {
  const [date, time] = value.split("T");
  return isValidDate(date) && isValidTime(time) && isTimeUnit(toMinutes(time))
    ? fromJst(date, time)
    : null;
}
