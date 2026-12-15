import { hasReached, isValidAnswerDeadline } from "@/domain/datetime/expiry";
import { eventSettingsSchema } from "./schema";
import { parseDeadline } from "./validate-settings";

// 回答受付の開始後にも変更できる項目（requirements.md 3.3「編集できる範囲」）の検証。
// DB関数 rename_event・extend_answer_deadline と同じ条件（判定の正はDB関数）。

const namesSchema = eventSettingsSchema.pick({ title: true, className: true });

export type EventNames = { title: string; className: string };

/** 面談名・クラス名を調べ、前後の空白を除いて返す。 */
export function validateEventNames(
  input: unknown,
): { names: EventNames } | { errors: Partial<EventNames> } {
  const parsed = namesSchema.safeParse(input);
  if (parsed.success) return { names: parsed.data };
  const errors: Partial<EventNames> = {};
  for (const issue of parsed.error.issues) {
    const field = issue.path[0] === "className" ? "className" : "title";
    errors[field] ??= issue.message;
  }
  return { errors };
}

/** 延長後の回答締切（"2027-01-12T17:00" の形）を調べる。今の締切より後で、最初の面談枠より前に限る。 */
export function validateDeadlineExtension(
  input: string,
  {
    currentDeadline,
    firstSlotAt,
  }: { currentDeadline: Date; firstSlotAt: Date | null },
  now: Date,
): { deadline: Date } | { error: string } {
  const deadline = parseDeadline(input);
  if (!deadline) {
    return { error: "回答締切は、正しい日時を5分単位で入力してください。" };
  }
  if (deadline <= currentDeadline) {
    return { error: "今の回答締切より後の日時にしてください。" };
  }
  if (hasReached(deadline, now)) {
    return { error: "回答締切は、現在より後にしてください。" };
  }
  if (firstSlotAt && !isValidAnswerDeadline(deadline, firstSlotAt)) {
    return { error: "回答締切は、最初の面談枠より前にしてください。" };
  }
  return { deadline };
}
