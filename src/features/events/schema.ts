import { z } from "zod";
import { MAX_CHILDREN } from "./headcount";

/** 入力の上限（docs/design.md 5章）。DBの制約と同じ値にする。 */
export const MAX_SLOTS = 300;
const MAX_TITLE_LENGTH = 100;
const MAX_CLASS_NAME_LENGTH = 50;
const MAX_CHOICES = 5;
/** 実施日と、1日の除外時間の件数。大量のデータの送信を防ぐ。 */
const MAX_DAYS = 100;
const MAX_BREAKS_PER_DAY = 20;

function text(label: string, maxLength: number) {
  return (
    z
      .string(`${label}を入力してください。`)
      .trim()
      .min(1, `${label}を入力してください。`)
      // DBと同じく、絵文字なども1文字と数える。
      .refine((value) => [...value].length <= maxLength, {
        error: `${label}は${maxLength}文字以内で入力してください。`,
      })
  );
}

function wholeNumber(label: string) {
  const message = `${label}を数字で入力してください。`;
  return z
    .string(message)
    .trim()
    .regex(/^\d{1,4}$/, message)
    .transform(Number);
}

function choiceCount(label: string) {
  const message = `${label}は1〜${MAX_CHOICES}件にしてください。`;
  return wholeNumber(label).pipe(
    z.number().min(1, message).max(MAX_CHOICES, message),
  );
}

const PLANNED_COUNT_MESSAGE = `対象人数は1〜${MAX_CHILDREN}人にしてください。`;

const timeRange = { startTime: z.string(), endTime: z.string() };

/** 面談設定の入力内容の形式。日時の正しさは validate-settings.ts で調べる。 */
export const eventSettingsSchema = z.object({
  title: text("面談名", MAX_TITLE_LENGTH),
  className: text("クラス名", MAX_CLASS_NAME_LENGTH),
  plannedChildCount: wholeNumber("対象人数").pipe(
    z
      .number()
      .min(1, PLANNED_COUNT_MESSAGE)
      .max(MAX_CHILDREN, PLANNED_COUNT_MESSAGE),
  ),
  answerDeadline: z
    .string("回答締切を入力してください。")
    .regex(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/,
      "回答締切の日付と時刻を入力してください。",
    ),
  meetingMinutes: wholeNumber("面談時間"),
  bufferMinutes: wholeNumber("準備時間"),
  /** 希望時間帯の単位（30分・60分）。選べる値かどうかは validate-settings.ts で調べる */
  windowMinutes: wholeNumber("希望時間帯の単位"),
  maxChoices: choiceCount("最大回答数"),
  requiredChoices: choiceCount("必須回答数"),
  days: z
    .array(
      z.object({
        date: z.string(),
        ...timeRange,
        breaks: z.array(z.object(timeRange)).max(MAX_BREAKS_PER_DAY),
      }),
    )
    .min(1, "面談期間を入力し、実施日を反映してください。")
    .max(MAX_DAYS, `実施日は${MAX_DAYS}日以内にしてください。`),
});

/** 画面の入力欄の値（数字も文字列のまま持つ）。 */
export type EventSettingsInput = z.input<typeof eventSettingsSchema>;
export type EventSettings = z.output<typeof eventSettingsSchema>;
