/**
 * 送信元（Origin ヘッダー）が、このサイトのアドレスと同じか。
 * 偽サイトからの送信（CSRF）を断るために使う。Origin がない送信も断る。
 */
export function isSameOrigin(
  originHeader: string | null,
  expectedOrigin: string,
): boolean {
  if (!originHeader) return false;
  try {
    return new URL(originHeader).origin === new URL(expectedOrigin).origin;
  } catch {
    return false;
  }
}
