"use client";

import { useRef, type ReactNode, type RefObject } from "react";
import { Button, type ButtonVariant } from "./button";
import { DialogFrame } from "./dialog-frame";
import { useAction } from "./use-action";
import { useHydrated } from "./use-hydrated";

type ConfirmDialogPanelProps = {
  /** 開くのは呼び出し側（dialogRef.current.showModal()）。 */
  dialogRef: RefObject<HTMLDialogElement | null>;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  pendingLabel: string;
  /** 確かめる操作の重さ。danger（削除など、元に戻せない操作）は確定ボタンを赤の塗りにする。 */
  tone?: "primary" | "danger";
  /**
   * 成功したらダイアログを閉じる。
   * 失敗の理由を利用者に伝える場合は、そのまま表示できる文を error で返す。
   * 例外の場合は、詳細を表示せずに共通の文言を表示する。
   */
  onConfirm: () => Promise<{ error: string } | void>;
  /** 成功してダイアログを閉じた後の処理（結果の表示など） */
  onSuccess?: () => void;
};

/**
 * 確認のダイアログだけ（開くボタンを持たない）。
 * 一覧の「…」メニューのように、開くボタンが別の場所にあり、先に消える場合に使う。
 */
export function ConfirmDialogPanel({
  dialogRef,
  title,
  children,
  confirmLabel,
  pendingLabel,
  tone = "primary",
  onConfirm,
  onSuccess,
}: ConfirmDialogPanelProps) {
  const { pending, error: errorMessage, run, clearError } = useAction();

  function handleConfirm() {
    run(onConfirm, () => {
      dialogRef.current?.close();
      onSuccess?.();
    });
  }

  return (
    <DialogFrame
      dialogRef={dialogRef}
      title={title}
      isBusy={pending}
      // 次に開いたとき、前の失敗の表示が残らないようにする。
      onClose={clearError}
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
            <Button variant={tone} disabled={pending} onClick={handleConfirm}>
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
  );
}

type ConfirmDialogProps = Omit<ConfirmDialogPanelProps, "dialogRef"> & {
  triggerLabel: string;
  /** 指定すると、ボタンを絵だけで表示する（triggerLabel は読み上げに使う）。 */
  triggerIcon?: ReactNode;
  /** 読み上げ用の名前。一覧の各行に同じボタンがある場合に、対象を含めて区別する。 */
  triggerAriaLabel?: string;
  /** 開くボタンの見た目（指定しなければ tone と同じ塗り） */
  triggerVariant?: ButtonVariant;
};

/** 取り消せない操作などの前に、内容を確認してもらうためのボタンとダイアログ。 */
export function ConfirmDialog({
  triggerLabel,
  triggerIcon,
  triggerAriaLabel,
  triggerVariant,
  ...panelProps
}: ConfirmDialogProps) {
  const hydrated = useHydrated();
  const dialogRef = useRef<HTMLDialogElement>(null);

  return (
    <>
      {/* JavaScriptの準備が終わるまでは、押しても反応しないため無効にする。 */}
      <Button
        variant={
          triggerIcon
            ? "icon"
            : (triggerVariant ?? panelProps.tone ?? "primary")
        }
        aria-label={triggerIcon ? triggerLabel : triggerAriaLabel}
        disabled={!hydrated}
        onClick={() => dialogRef.current?.showModal()}
      >
        {triggerIcon ?? triggerLabel}
      </Button>
      <ConfirmDialogPanel dialogRef={dialogRef} {...panelProps} />
    </>
  );
}
