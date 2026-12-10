import "server-only";
import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";
import type { Database } from "@/types/database.types";
import {
  getSupabaseConfig,
  sessionCookieOptions,
  withoutExpiry,
} from "./config";

/** ログイン中の管理者の権限で接続する。リクエストごとに作り、使い回さない。 */
export async function createSessionClient() {
  // 期限の確認に現在時刻を使うため、画面の先読みではなくリクエスト時に実行する。
  await io();
  const cookieStore = await cookies();
  const { url, publishableKey } = getSupabaseConfig();

  return createServerClient<Database>(url, publishableKey, {
    cookieOptions: sessionCookieOptions,
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (cookiesToSet) => {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, withoutExpiry(options));
          }
        } catch {
          // 画面の表示中はCookieを書き込めない。更新は proxy.ts で済んでいる。
        }
      },
    },
  });
}
