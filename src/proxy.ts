import { NextResponse, type NextRequest } from "next/server";
import { refreshSession } from "@/lib/supabase/refresh-session";

/**
 * ログイン状態を更新し、適切な画面へ案内する。
 * これは入口の案内にすぎず、各ページと各Server Actionでも必ず本人確認を行う。
 */
export async function proxy(request: NextRequest) {
  const { response, isSignedIn } = await refreshSession(request);

  // 保存などの送信（POST）は案内せず、Server Action の本人確認に任せる。
  if (request.method !== "GET") return response;

  const isLoginPage = request.nextUrl.pathname === "/login";
  if (isLoginPage === isSignedIn) {
    const destination = isSignedIn ? "/admin" : "/login";
    const redirect = NextResponse.redirect(new URL(destination, request.url));
    for (const cookie of response.cookies.getAll()) {
      redirect.cookies.set(cookie);
    }
    redirect.headers.set("Cache-Control", "private, no-store");
    return redirect;
  }
  return response;
}

export const config = { matcher: ["/admin/:path*", "/login"] };
