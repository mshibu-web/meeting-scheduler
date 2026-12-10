import { NextResponse } from "next/server";
import { createSessionClient } from "@/lib/supabase/session-client";

/**
 * ログアウトする。
 *
 * Next.jsは移動前の画面を裏に保持するため、画面内の移動（Server Action の redirect）では、
 * 前の人の画面が残る。普通のフォームの送信にして、画面全体を読み込み直させる。
 * ログインのCookieは SameSite=Lax のため、他のサイトからの送信ではログアウトされない。
 */
export async function POST() {
  const supabase = await createSessionClient();
  // 同じアカウントを使う他の端末は、ログインしたままにする。
  const { error } = await supabase.auth.signOut({ scope: "local" });
  if (error) console.error("logout:", error.code ?? "unknown");
  // URLは、サーバー内部のホスト名が入らないよう、相対の形で返す。
  return new NextResponse(null, {
    status: 303,
    headers: { Location: "/login" },
  });
}
