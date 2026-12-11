"use client";

import { useRef, type ReactNode } from "react";
import { Button, type ButtonVariant } from "./button";
import { DialogFrame } from "./dialog-frame";
import { useAction } from "./use-action";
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
  /** 成功してダイアログを閉じた後の処理（結果の表示など） */
  onSuccess?: () => void;
};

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
  onSuccess,
}: ConfirmDialogProps) {
  const hydrated = useHydrated();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const { pending, error: errorMessage, run, clearError } = useAction();

  function openDialog() {
    clearError();
    dialogRef.current?.showModal();
  }

  function handleConfirm() {
    run(onConfirm, () => {
      dialogRef.current?.close();
      onSuccess?.();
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
