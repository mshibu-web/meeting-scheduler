"use client";

import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { deleteEvent } from "../actions";

type DeleteEventButtonProps = {
  eventId: string;
  title: string;
  /** ゴミ箱の絵だけで表示する。 */
  iconOnly?: boolean;
};

export function DeleteEventButton({
  eventId,
  title,
  iconOnly = false,
}: DeleteEventButtonProps) {
  return (
    <ConfirmDialog
      triggerLabel={iconOnly ? `「${title}」を削除` : "案件を削除"}
      triggerIcon={iconOnly ? <TrashIcon /> : undefined}
      title="この案件を削除しますか？"
      confirmLabel="削除する"
      pendingLabel="削除中…"
      variant="danger"
      onConfirm={() => deleteEvent(eventId)}
    >
      <p className="font-bold wrap-anywhere">「{title}」</p>
      <p className="mt-2">
        設定と名簿がすべて削除されます。元に戻すことはできません。
      </p>
    </ConfirmDialog>
  );
}

function TrashIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-6"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" />
    </svg>
  );
}
