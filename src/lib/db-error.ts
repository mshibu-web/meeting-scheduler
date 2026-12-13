/** DB関数が返すエラーコード（supabase/migrations/）と、画面に表示する文言。 */
const MESSAGES = new Map([
  ["not_found", "案件が見つかりません。画面を更新してください。"],
  ["event_ended", "この案件は終了しています。画面を更新してください。"],
  [
    "invalid_status",
    "案件の状態が変わったため、操作できません。画面を更新してください。",
  ],
  [
    "invalid_settings",
    "設定内容に誤りがあります。入力内容を確認してください。",
  ],
  [
    "invalid_name",
    "名前の長さが正しくありません。空欄や、長すぎる名前がないか確認してください。",
  ],
  [
    "invalid_guide_template",
    "案内文に誤りがあります。{URL} があるか、使えない差し込み項目がないか確認してください。",
  ],
  [
    "invalid_links",
    "URLを発行できない園児が含まれています。画面を更新してください。",
  ],
  [
    "too_many_children",
    "園児は1つの案件に100人まで登録できます。人数を確認してください。",
  ],
  ["deadline_passed", "回答締切を過ぎています。回答締切を変更してください。"],
  [
    "not_enough_slots",
    "面談枠が足りないため、回答の受付を開始できません。実施日や時間帯を追加してください。",
  ],
  [
    "deadline_not_before_first_slot",
    "回答締切は、最初の面談枠より前にしてください。",
  ],
]);

const UNEXPECTED_MESSAGE =
  "処理を完了できませんでした。時間をおいて、もう一度お試しください。";

/**
 * DB関数のエラーを、画面に表示する文言に変換する。
 * エラー文には個人情報が含まれうるため、ログにはコードだけを残す。
 */
export function toUserMessage(
  operation: string,
  error: { message: string; code?: string },
): string {
  const message = MESSAGES.get(error.message);
  console.error(
    `${operation}:`,
    message ? error.message : error.code || "unknown",
  );
  return message ?? UNEXPECTED_MESSAGE;
}
