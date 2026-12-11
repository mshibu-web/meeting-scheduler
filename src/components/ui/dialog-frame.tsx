"use client";

import { useId, useLayoutEffect, type ReactNode, type RefObject } from "react";

type DialogFrameProps = {
  /** 開く・閉じるは、呼び出し側がこの参照の showModal()・close() で行う。 */
  dialogRef: RefObject<HTMLDialogElement | null>;
  title: string;
  /** 本文。長いときは、この部分だけをスクロールする。 */
  children: ReactNode;
  /** 本文の下に常に表示する、ボタンなど。 */
  actions: ReactNode;
  /** 処理中は、Escキーなどで閉じないようにする。 */
  isBusy?: boolean;
};

/**
 * 確認や選択のためのダイアログの外枠（見出し・本文・ボタン欄）。
 * 低い画面では本文だけをスクロールさせ、ボタンを常に表示する。
 */
export function DialogFrame({
  dialogRef,
  title,
  children,
  actions,
  isBusy = false,
}: DialogFrameProps) {
  const titleId = useId();

  // Next.jsは移動前の画面を保持するため、戻ったときに開いたままにならないよう閉じる。
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    return () => dialog?.close();
  }, [dialogRef]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      // onCancel は closedby に対応していないブラウザのための予備。
      closedby={isBusy ? "none" : "closerequest"}
      onCancel={(event) => {
        if (isBusy) event.preventDefault();
      }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md flex-col rounded-xl bg-surface p-6 text-foreground backdrop:bg-foreground/50 open:flex"
    >
      <h2 id={titleId} className="text-lg font-bold">
        {title}
      </h2>
      <div className="mt-3 min-h-0 flex-1 overflow-y-auto">{children}</div>
      <div className="mt-6">{actions}</div>
    </dialog>
  );
}
