"use client";

import { useRef, type ReactNode } from "react";
import {
  Button,
  type ButtonSize,
  type ButtonVariant,
} from "@/components/ui/button";
import { ConfirmDialogPanel } from "@/components/ui/confirm-dialog";
import { COPY_FAILED_MESSAGE, CopyButton, writeClipboard } from "./copy-button";

type SavedTextCopyButtonProps = {
  /** コピーする文（保存済みの案内文） */
  text: string;
  children: ReactNode;
  ariaLabel?: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** 保存していない個別案内文の数（0 ならそのままコピーする） */
  unsavedCount: number;
  /** 確認で、保存していない人数も示すか（まとめてコピーする場合） */
  showsUnsavedCount?: boolean;
  onCopied: () => void;
};

/**
 * 保存済みの案内文をコピーするボタン。
 * 保存していない個別案内文があるときは、編集中の文はコピーされないことを、コピーの前に確かめる。
 */
export function SavedTextCopyButton({
  text,
  children,
  ariaLabel,
  variant = "secondary",
  size,
  unsavedCount,
  showsUnsavedCount = false,
  onCopied,
}: SavedTextCopyButtonProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  return (
    <>
      {unsavedCount > 0 ? (
        <Button
          variant={variant}
          size={size}
          aria-label={ariaLabel}
          onClick={() => dialogRef.current?.showModal()}
        >
          {children}
        </Button>
      ) : (
        <CopyButton
          text={text}
          ariaLabel={ariaLabel}
          variant={variant}
          size={size}
          onCopied={onCopied}
        >
          {children}
        </CopyButton>
      )}
      <ConfirmDialogPanel
        dialogRef={dialogRef}
        title="保存していない編集があります"
        confirmLabel="保存済みの案内文をコピー"
        pendingLabel="コピー中…"
        onConfirm={async () => {
          if (!(await writeClipboard(text))) {
            return { error: COPY_FAILED_MESSAGE };
          }
        }}
        onSuccess={onCopied}
      >
        <p>
          {showsUnsavedCount &&
            `${unsavedCount}人分の個別案内文が保存されていません。`}
          コピーするのは、保存済みの案内文です。編集中の内容を使う場合は、キャンセルして「保存する」を押してください。
        </p>
      </ConfirmDialogPanel>
    </>
  );
}
