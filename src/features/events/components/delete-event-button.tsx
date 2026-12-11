"use client";

import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { TrashIcon } from "@/components/ui/trash-icon";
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
