// 保護者の Cookie（docs/design.md 6章）。トークンそのものを持ち、表示のたびにハッシュにしてDBと照合する。

/** Cookie の名前。有効範囲を園児ごとのパスに限るため、兄弟姉妹でも同じ名前で別々に持てる。 */
export const SURVEY_COOKIE_NAME = "survey_token";

/** Cookie の有効期間（24時間）。切れたら、配布されたURLを開き直してもらう。 */
export const SURVEY_COOKIE_MAX_AGE_SECONDS = 24 * 60 * 60;

/** 園児ごとの画面のパス。リンクIDは秘密ではなく、単独では何も見られない。 */
export const surveyPath = (linkId: string) => `/survey/${linkId}`;

/**
 * Cookie の属性。JavaScript から読めず（HttpOnly）、HTTPS だけで送り（Secure）、
 * ほかのサイトからの送信では送らない（SameSite=Lax）。有効範囲はその園児の画面だけ。
 */
export function surveyCookieOptions(linkId: string) {
  return {
    httpOnly: true,
    secure: true,
    sameSite: "lax" as const,
    path: surveyPath(linkId),
    maxAge: SURVEY_COOKIE_MAX_AGE_SECONDS,
  };
}
