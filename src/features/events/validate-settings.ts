import { hasReached, isValidAnswerDeadline } from "@/domain/datetime/expiry";
import { fromJst, isValidDate, isValidTime } from "@/domain/datetime/jst";
import { generateWindows, type ChoiceWindow } from "@/domain/slots/generate";
import {
  findSlotSettingsErrors,
  hasEnoughWindows,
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
  /** 希望時間帯と、その中の面談枠 */
  windows: ChoiceWindow[];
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
  "invalid-window-minutes": "希望時間帯の単位は、30分か60分を選んでください。",
  "window-shorter-than-meeting":
    "希望時間帯の単位は、面談時間以上にしてください（面談は時間帯の中に収めます）。",
};

/** 面談設定の入力内容を調べ、正しければ希望時間帯と面談枠を作って返す。 */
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
  const windows = generateWindows({ ...settings, days });
  const slots = windows.flatMap((window) => window.slots);
  if (slots.length === 0) {
    errors.days =
      "この設定では面談枠が1つもできません。時間を見直してください。";
  } else if (slots.length > MAX_SLOTS) {
    errors.days = `面談枠は${MAX_SLOTS}個以内にしてください（現在${slots.length}個）。`;
  } else if (!isValidAnswerDeadline(answerDeadline, slots[0].startsAt)) {
    errors.answerDeadline = "回答締切は、最初の面談枠より前にしてください。";
  }
  if (!hasEnoughWindows(windows.length, settings.requiredChoices)) {
    // 保護者が必須の数だけ時間帯を選べないため、保存しない（DBでも同じ判定をする）。
    errors.requiredChoices = `必須回答数は、希望時間帯の数（${windows.length}）以下にしてください。`;
  }
  if (Object.keys(errors).length > 0) return { errors };

  return { settings: { ...settings, days }, answerDeadline, windows };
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
  if (
    code === "invalid-window-minutes" ||
    code === "window-shorter-than-meeting"
  )
    return "windowMinutes";
  const range = breakIndex === undefined ? "" : `.breaks.${breakIndex}`;
  return `days.${dayIndex}${range}.${field ?? "date"}`;
}

/** "2027-01-12T17:00" の形の締切を時点にする。日時が正しくないか、5分単位でなければ null。 */
export function parseDeadline(value: string): Date | null {
  const [date, time] = value.split("T");
  return isValidDate(date) && isValidTime(time) && isTimeUnit(toMinutes(time))
    ? fromJst(date, time)
    : null;
}
