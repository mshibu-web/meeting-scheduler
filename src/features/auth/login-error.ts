/** Supabaseのログインのエラーコードを、画面に表示する文言に変換する。 */
export function toLoginErrorMessage(code: string | undefined): string {
  switch (code) {
    // アカウントの有無を推測されないよう、どちらが違うかは示さない。
    case "invalid_credentials":
      return "メールアドレスまたはパスワードが違います。";
    case "over_request_rate_limit":
      return "ログインの試行が多すぎます。5分ほど待ってから、もう一度お試しください。";
    default:
      return "ログインできませんでした。時間をおいて、もう一度お試しください。";
  }
}
