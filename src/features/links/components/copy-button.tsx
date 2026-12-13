"use client";

import { useState, type ReactNode } from "react";
import {
  Button,
  type ButtonSize,
  type ButtonVariant,
} from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { useHydrated } from "@/components/ui/use-hydrated";

export const COPY_FAILED_MESSAGE =
  "コピーできませんでした。表示されているURLを選択してコピーしてください。";

/** 文をクリップボードにコピーする。権限がない・対応していないブラウザでは false を返す。 */
export async function writeClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

type CopyButtonProps = {
  text: string;
  children: ReactNode;
  /** 読み上げ用の名前（画面の文字だけでは、どの園児の分か分からない場合） */
  ariaLabel?: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** コピーできたとき。完了の表示は呼び出し側で行う。 */
  onCopied: () => void;
};

/** 文をクリップボードにコピーするボタン。できなかったときは、その下に理由を表示する。 */
export function CopyButton({
  text,
  children,
  ariaLabel,
  variant = "secondary",
  size,
  onCopied,
}: CopyButtonProps) {
  const hydrated = useHydrated();
  const [hasFailed, setHasFailed] = useState(false);

  async function copy() {
    const copied = await writeClipboard(text);
    setHasFailed(!copied);
    if (copied) onCopied();
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <Button
        variant={variant}
        size={size}
        disabled={!hydrated}
        aria-label={ariaLabel}
        onClick={copy}
      >
        {children}
      </Button>
      <div role="alert" className="empty:hidden">
        {hasFailed && <FieldError message={COPY_FAILED_MESSAGE} />}
      </div>
    </div>
  );
}
