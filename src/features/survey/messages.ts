// 保護者の画面の共通の文言（requirements.md 3.12・3.17、docs/design.md 6章）。

/**
 * 利用できない個別URLの案内。存在しない・無効化・対象外・受付前・終了のどれでも同じにし、
 * 理由やURLの有無を推測させない。
 */
export const UNAVAILABLE_TITLE = "このリンクは現在ご利用いただけません。";
export const UNAVAILABLE_DETAIL =
  "ご不明な点は、園・学校にお問い合わせください。";

/**
 * 画面の Cookie がない（期限切れ・別の端末など）ときの案内。
 * URLの有効・無効とは関係なく出すため、手がかりにならない。
 */
export const REOPEN_TITLE = "配布されたURLをもう一度開いてください";
export const REOPEN_DETAIL =
  "安全のため、一定時間がたつと、この画面は開けなくなります。園・学校から届いたURLを、もう一度開いてください。";
