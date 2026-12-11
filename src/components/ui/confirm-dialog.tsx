"use client";

import { unstable_rethrow } from "next/navigation";
import { useRef, useState, useTransition, type ReactNode } from "react";
import { Button, type ButtonVariant } from "./button";
import { DialogFrame } from "./dialog-frame";
import { useHydrated } from "./use-hydrated";

type ConfirmDialogProps = {
  triggerLabel: string;
  /** 指定すると、ボタンを絵だけで表示する（triggerLabel は読み上げに使う）。 */
  triggerIcon?: ReactNode;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  pendingLabel: string;
  variant?: ButtonVariant;
  /**
   * 成功したらダイアログを閉じる。
   * 失敗の理由を利用者に伝える場合は、そのまま表示できる文を error で返す。
   * 例外の場合は、詳細を表示せずに共通の文言を表示する。
   */
  onConfirm: () => Promise<{ error: string } | void>;
};

const UNEXPECTED_ERROR_MESSAGE =
  "処理を完了できませんでした。通信状況を確認して、もう一度お試しください。";

/** 取り消せない操作などの前に、内容を確認してもらうためのボタンとダイアログ。 */
export function ConfirmDialog({
  triggerLabel,
  triggerIcon,
  title,
  children,
  confirmLabel,
  pendingLabel,
  variant = "primary",
  onConfirm,
}: ConfirmDialogProps) {
  const hydrated = useHydrated();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [pending, startTransition] = useTransition();

  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  function openDialog() {
    setErrorMessage(null);
    dialogRef.current?.showModal();
  }

  function handleConfirm() {
    setErrorMessage(null);
    startTransition(async () => {
      try {
        const result = await onConfirm();
        if (result) {
          setErrorMessage(result.error);
        } else {
          dialogRef.current?.close();
        }
      } catch (error) {
        // redirect() などの Next.js の内部処理は、失敗として扱わない。
        unstable_rethrow(error);
        setErrorMessage(UNEXPECTED_ERROR_MESSAGE);
      }
    });
  }

  return (
    <>
      {/* JavaScriptの準備が終わるまでは、押しても反応しないため無効にする。 */}
      <Button
        variant={triggerIcon ? "icon" : variant}
        aria-label={triggerIcon ? triggerLabel : undefined}
        disabled={!hydrated}
        onClick={openDialog}
      >
        {triggerIcon ?? triggerLabel}
      </Button>
      <DialogFrame
        dialogRef={dialogRef}
        title={title}
        isBusy={pending}
        actions={
          <div className="flex flex-col gap-4">
            {errorMessage && (
              <p role="alert" className="font-bold text-danger">
                <span aria-hidden="true">⚠ </span>
                {errorMessage}
              </p>
            )}
            <div className="flex flex-wrap justify-end gap-3">
              <Button
                variant="secondary"
                disabled={pending}
                onClick={() => dialogRef.current?.close()}
              >
                キャンセル
              </Button>
              <Button
                variant={variant}
                disabled={pending}
                onClick={handleConfirm}
              >
                {pending
                  ? pendingLabel
                  : errorMessage
                    ? "もう一度試す"
                    : confirmLabel}
              </Button>
            </div>
          </div>
        }
      >
        {children}
      </DialogFrame>
    </>
  );
}
