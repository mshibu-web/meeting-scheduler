import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database.types";
import { getSupabaseConfig } from "./config";

/**
 * 保護者向けの処理で、秘密キー（SUPABASE_SECRET_KEY）を使って接続する。
 * 使えるのは保護者用のDB関数（get_survey・submit_response）だけで、トークンの検証の後にだけ呼ぶ。
 * 秘密キーはサーバーの中だけで使い、ブラウザには渡さない（"server-only"）。
 */
export function createServiceClient() {
  const { url } = getSupabaseConfig();
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!secretKey) {
    throw new Error("環境変数 SUPABASE_SECRET_KEY が設定されていません。");
  }
  return createClient<Database>(url, secretKey, {
    // ログインの状態は持たない（保護者はトークンで確かめる）。
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
