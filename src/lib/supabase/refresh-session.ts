import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {
  getSupabaseConfig,
  sessionCookieOptions,
  withoutExpiry,
} from "./config";

/** 期限の近いログイン状態を更新し、ログイン中かどうかを返す（proxy.ts 専用）。 */
export async function refreshSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const { url, publishableKey } = getSupabaseConfig();

  const supabase = createServerClient(url, publishableKey, {
    cookieOptions: sessionCookieOptions,
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookiesToSet, headers) => {
        // 更新した内容を、この後に表示する画面とブラウザの両方に渡す。
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, withoutExpiry(options));
        }
        for (const [name, value] of Object.entries(headers)) {
          response.headers.set(name, value);
        }
      },
    },
  });

  // Cookieの値をそのまま信用せず、ログイン証の署名と期限を確認する。
  const { data } = await supabase.auth.getClaims();
  return { response, isSignedIn: Boolean(data) };
}
