import type { CookieOptions, CookieOptionsWithName } from "@supabase/ssr";

function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(`環境変数 ${name} が設定されていません。`);
  return value;
}

/** ログイン中の本人の権限で接続するための設定。RLSが適用される。 */
export function getSupabaseConfig() {
  return {
    url: required(
      "NEXT_PUBLIC_SUPABASE_URL",
      process.env.NEXT_PUBLIC_SUPABASE_URL,
    ),
    publishableKey: required(
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    ),
  };
}

/** ログインのCookie。ブラウザからDBに直接通信しないため、JavaScriptには読ませない。 */
export const sessionCookieOptions: CookieOptionsWithName = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/",
};

/**
 * 共用のPCで次の人に使われないよう、ブラウザを閉じたらログインが終わるCookieにする。
 * （保存期限を付けない。ログアウト時の削除の指定だけは残す。）
 */
export function withoutExpiry(options: CookieOptions): CookieOptions {
  if (options.maxAge === 0) return options;
  const sessionOptions = { ...options };
  delete sessionOptions.maxAge;
  delete sessionOptions.expires;
  return sessionOptions;
}
