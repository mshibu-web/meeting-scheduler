import { UNAVAILABLE_TITLE } from "./messages";

export const CLOSED_MESSAGE = "回答の受付は終了しました。";
export const INVALID_CHOICES_MESSAGE =
  "選んだ日時を確認できませんでした。画面を更新して、もう一度選んでください。";
const FAILED_MESSAGE =
  "送信できませんでした。通信状況を確認して、もう一度お試しください。";

/** DB関数 submit_response のエラーコードと、保護者に表示する文。 */
const MESSAGES = new Map([
  // 使えない理由は区別せず、共通の文言にする。
  ["link_unavailable", UNAVAILABLE_TITLE],
  ["deadline_passed", CLOSED_MESSAGE],
  ["invalid_choice_count", INVALID_CHOICES_MESSAGE],
  ["invalid_choices", INVALID_CHOICES_MESSAGE],
]);

/**
 * 回答の保存に失敗したときの、表示する文と、画面を更新すべきか
 * （使えない・締切後は、更新して、その状態の画面にする）。
 * 決まったコード以外は、詳細を出さずに共通の文にする。
 */
export function toSubmitError(code: string): {
  message: string;
  isKnown: boolean;
  shouldRefresh: boolean;
} {
  const message = MESSAGES.get(code);
  return {
    message: message ?? FAILED_MESSAGE,
    isKnown: message !== undefined,
    shouldRefresh: message === UNAVAILABLE_TITLE || message === CLOSED_MESSAGE,
  };
}
