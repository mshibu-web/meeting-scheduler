"use client";

import { unstable_rethrow } from "next/navigation";
import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { Button, type ButtonVariant } from "./button";
import { useHydrated } from "./use-hydrated";

type ConfirmDialogProps = {
  triggerLabel: string;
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
  title,
  children,
  confirmLabel,
  pendingLabel,
  variant = "primary",
  onConfirm,
}: ConfirmDialogProps) {
  const hydrated = useHydrated();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [pending, startTransition] = useTransition();

  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Next.jsは移動前の画面を保持するため、戻ったときに開いたままにならないよう閉じる。
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    return () => dialog?.close();
  }, []);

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
      <Button variant={variant} disabled={!hydrated} onClick={openDialog}>
        {triggerLabel}
      </Button>
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        // 実行中は Esc キーなどで閉じないようにする。
        // onCancel は closedby に対応していないブラウザのための予備。
        closedby={pending ? "none" : "closerequest"}
        onCancel={(event) => {
          if (pending) event.preventDefault();
        }}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl bg-surface p-6 text-foreground backdrop:bg-foreground/50"
      >
        <h2 id={titleId} className="text-lg font-bold">
          {title}
        </h2>
        <div className="mt-3">{children}</div>
        {errorMessage && (
          <p role="alert" className="mt-4 font-bold text-danger">
            <span aria-hidden="true">⚠ </span>
            {errorMessage}
          </p>
        )}
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <Button
            variant="secondary"
            disabled={pending}
            onClick={() => dialogRef.current?.close()}
          >
            キャンセル
          </Button>
          <Button variant={variant} disabled={pending} onClick={handleConfirm}>
            {pending
              ? pendingLabel
              : errorMessage
                ? "もう一度試す"
                : confirmLabel}
          </Button>
        </div>
      </dialog>
    </>
  );
}
