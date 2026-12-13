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
  /** 閉じたとき（どの方法で閉じても呼ぶ） */
  onClose?: () => void;
};

/**
 * 確認や選択のためのダイアログの外枠（見出し・本文・ボタン欄）。
 * 低い画面では本文だけをスクロールさせ、ボタンを常に表示する。
 *
 * 見た目の決まり（すべてのダイアログで共通）：
 * - 見出しと本文は左揃え。本文の段落・注意・一覧は、間隔をそろえて縦に並べる（子要素に余白を付けない）。
 * - 重要な注意は WarningMessage（淡いオレンジ）で示す。
 * - ボタンは右揃え。キャンセルは枠線、主な操作は塗り（危険な操作は赤の塗り）にする。
 *   選択肢が3つ以上で1行に収まらない場合は、同じ幅で縦に並べ、主な操作を一番上、キャンセルを一番下にする。
 */
export function DialogFrame({
  dialogRef,
  title,
  children,
  actions,
  isBusy = false,
  onClose,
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
      onClose={onClose}
      onCancel={(event) => {
        if (isBusy) event.preventDefault();
      }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md flex-col rounded-xl bg-surface p-6 text-foreground backdrop:bg-foreground/50 open:flex"
    >
      <h2 id={titleId} className="text-left text-lg font-bold wrap-anywhere">
        {title}
      </h2>
      <div className="mt-4 flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto text-left leading-relaxed">
        {children}
      </div>
      <div className="mt-6">{actions}</div>
    </dialog>
  );
}
