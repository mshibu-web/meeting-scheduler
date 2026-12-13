type AppOriginInput = {
  /** 環境変数 APP_ORIGIN の値 */
  configured: string | undefined;
  isProduction: boolean;
  /** アクセスしたアドレス（開発中で未設定の場合だけ使う） */
  requestOrigin: string | undefined;
};

/**
 * 個別URLに使うサイトのアドレス（例：https://example.com）を決める。
 * 本番では APP_ORIGIN（https）を必ず使い、リクエストの Host は使わない（偽装できるため）。
 * 条件を満たさなければ、URLを発行しないよう例外にする。
 */
export function resolveAppOrigin({
  configured,
  isProduction,
  requestOrigin,
}: AppOriginInput): string {
  if (configured) {
    const url = new URL(configured);
    if (isProduction && url.protocol !== "https:") {
      throw new Error("APP_ORIGIN must use https");
    }
    return url.origin;
  }
  if (isProduction) throw new Error("APP_ORIGIN is not set");
  if (!requestOrigin) throw new Error("request origin is unknown");
  return new URL(requestOrigin).origin;
}
