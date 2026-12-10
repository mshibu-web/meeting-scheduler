"use client";

import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { deleteEvent } from "../actions";

export function DeleteEventButton({ eventId }: { eventId: string }) {
  return (
    <ConfirmDialog
      triggerLabel="案件を削除"
      title="この案件を削除しますか？"
      confirmLabel="削除する"
      pendingLabel="削除中…"
      variant="danger"
      onConfirm={() => deleteEvent(eventId)}
    >
      <p>設定と名簿がすべて削除されます。元に戻すことはできません。</p>
    </ConfirmDialog>
  );
}
