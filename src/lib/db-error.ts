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
    "not_enough_windows",
    "希望時間帯の数が必須回答数より少ないため、保存できません。必須回答数を減らすか、実施日や時間を追加してください。",
  ],
  [
    "invalid_deadline",
    "回答締切を延長できませんでした。今の締切と現在より後の日時を、5分単位で指定してください。",
  ],
  [
    "deadline_not_before_first_slot",
    "回答締切は、最初の面談枠より前にしてください。",
  ],
  ["deadline_not_passed", "回答締切の前のため、日程の調整を始められません。"],
  [
    "schedule_changed",
    "ほかの画面で日程が変更されました。最新の内容を表示したので、確認してからもう一度操作してください。",
  ],
  [
    "invalid_assignment",
    "割り当てできない内容が含まれています。画面を更新してください。",
  ],
  [
    "agreement_required",
    "希望外の日時にするには、保護者と合意済みであることの確認が必要です。",
  ],
  [
    "slot_taken",
    "その面談枠は、ほかの園児に割り当てられています。画面を更新してください。",
  ],
  [
    "unassigned_children",
    "面談日時が決まっていない園児がいるため、確定できません。手動で割り当てるか、対象外にしてください。",
  ],
  [
    "too_late_to_confirm",
    "最後の面談日から7日以上たっているため、確定できません。",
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
