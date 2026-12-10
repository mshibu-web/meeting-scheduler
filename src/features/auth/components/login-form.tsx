"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/components/ui/submit-button";
import { TextField } from "@/components/ui/text-field";
import { login } from "../actions";

export function LoginForm() {
  const [state, formAction] = useActionState(login, { email: "" });

  return (
    // 入力の誤りは、サーバー側の検証の文言で案内する。
    <form action={formAction} noValidate className="flex flex-col gap-5">
      {state.formError && (
        <p role="alert" className="font-bold text-danger">
          <span aria-hidden="true">⚠ </span>
          {state.formError}
        </p>
      )}
      <TextField
        label="メールアドレス"
        name="email"
        type="email"
        autoComplete="username"
        required
        defaultValue={state.email}
        error={state.fieldErrors?.email?.[0]}
      />
      <TextField
        label="パスワード"
        name="password"
        type="password"
        autoComplete="current-password"
        required
        error={state.fieldErrors?.password?.[0]}
      />
      <SubmitButton pendingLabel="ログイン中…">ログイン</SubmitButton>
    </form>
  );
}
