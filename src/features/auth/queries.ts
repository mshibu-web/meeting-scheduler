import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createSessionClient } from "@/lib/supabase/session-client";

/**
 * ログイン中の管理者を返す。ログインしていなければログイン画面へ移動する。
 * 管理画面の各ページと、各Server Actionの先頭で必ず呼ぶ。
 */
export const requireAdmin = cache(async () => {
  const supabase = await createSessionClient();
  const { data } = await supabase.auth.getClaims();
  if (!data) redirect("/login");
  return { id: data.claims.sub };
});
