"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Button, type ButtonVariant } from "./button";
import { useHydrated } from "./use-hydrated";

type SubmitButtonProps = {
  children: ReactNode;
  pendingLabel: string;
  variant?: ButtonVariant;
};

/**
 * フォームの送信ボタン。送信中は押せなくして、二重送信を防ぐ。
 *
 * Referrer-Policy が no-referrer のとき、JavaScriptの読み込み前に送信すると
 * Origin が null になり Server Action に拒否されるため、それまでは無効にする。
 */
export function SubmitButton({
  children,
  pendingLabel,
  variant,
}: SubmitButtonProps) {
  const hydrated = useHydrated();
  const { pending } = useFormStatus();

  return (
    <Button type="submit" variant={variant} disabled={!hydrated || pending}>
      {pending ? pendingLabel : children}
    </Button>
  );
}
