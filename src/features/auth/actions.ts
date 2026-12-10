"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createSessionClient } from "@/lib/supabase/session-client";
import { toLoginErrorMessage } from "./login-error";
import { loginSchema } from "./schema";

export type LoginState = {
  /** 入力し直さずに済むよう、画面に戻すメールアドレス。パスワードは戻さない。 */
  email: string;
  fieldErrors?: { email?: string[]; password?: string[] };
  formError?: string;
};

export async function login(
  _previousState: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const input = {
    email: formData.get("email"),
    password: formData.get("password"),
  };
  const email = typeof input.email === "string" ? input.email : "";

  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) {
    return { email, fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }

  const supabase = await createSessionClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    // メールアドレスなどを記録しないよう、エラーコードだけを残す。
    console.error("login:", error.code ?? "unknown");
    return { email, formError: toLoginErrorMessage(error.code) };
  }
  redirect("/admin");
}

export async function logout(): Promise<void> {
  const supabase = await createSessionClient();
  // 同じアカウントを使う他の端末は、ログインしたままにする。
  const { error } = await supabase.auth.signOut({ scope: "local" });
  if (error) console.error("logout:", error.code ?? "unknown");
  redirect("/login");
}
