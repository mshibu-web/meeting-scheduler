"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { FieldError } from "@/components/ui/field-error";
import { SuccessMessage } from "@/components/ui/success-message";
import { TrashIcon } from "@/components/ui/trash-icon";
import { useAction } from "@/components/ui/use-action";
import { useHydrated } from "@/components/ui/use-hydrated";
import { deleteChild, setChildExcluded } from "../actions";
import type { RosterPermissions } from "../permissions";
import type { RosterChild } from "../queries";
import { ChildNameEditor } from "./child-name-editor";
import { ChildStatus } from "./child-status";

type ChildRowProps = {
  child: RosterChild;
  number: number;
  permissions: RosterPermissions;
  message: string | null;
  /** 操作が終わったときに、この行に表示するメッセージを渡す。 */
  onDone: (message: string) => void;
  /** 削除した後（行が消えるため、メッセージは一覧に表示する） */
  onDeleted: () => void;
};

/** 名簿の1人分。名前の修正・対象外の設定・削除ができる。 */
export function ChildRow({
  child,
  number,
  permissions,
  message,
  onDone,
  onDeleted,
}: ChildRowProps) {
  const hydrated = useHydrated();
  const [isEditing, setIsEditing] = useState(false);
  const { pending, error, run } = useAction();

  if (isEditing) {
    return (
      <ChildNameEditor
        child={child}
        number={number}
        onCancel={() => setIsEditing(false)}
        onSaved={() => {
          setIsEditing(false);
          onDone("名前を修正しました");
        }}
      />
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="w-8 shrink-0 text-right text-muted">{number}</span>
        <span
          data-testid="child-name"
          className={`min-w-0 flex-1 basis-40 font-bold wrap-anywhere ${child.isExcluded ? "text-muted line-through" : ""}`}
        >
          {child.name}
        </span>
        <ChildStatus child={child} />
        <div className="flex flex-wrap items-center gap-2">
          {permissions.canRename && (
            <Button
              variant="secondary"
              disabled={!hydrated}
              aria-label={`「${child.name}」の名前を修正`}
              onClick={() => setIsEditing(true)}
            >
              修正
            </Button>
          )}
          {permissions.canAdd &&
            (child.isExcluded ? (
              <Button
                variant="secondary"
                disabled={!hydrated || pending}
                aria-label={`「${child.name}」を対象に戻す`}
                onClick={() =>
                  run(
                    () => setChildExcluded(child.id, false),
                    () => onDone("対象に戻しました"),
                  )
                }
              >
                {pending ? "処理中…" : "対象に戻す"}
              </Button>
            ) : (
              <ConfirmDialog
                triggerLabel="対象外にする"
                title={`「${child.name}」を対象外にしますか？`}
                confirmLabel="対象外にする"
                pendingLabel="処理中…"
                variant="secondary"
                onConfirm={() => setChildExcluded(child.id, true)}
                onSuccess={() => onDone("対象外にしました")}
              >
                <p>
                  対象外の園児は、自動調整と回答率の計算から除きます。個別URLでは回答できなくなります。
                </p>
                <p className="mt-2">
                  回答した内容は残ります。あとで対象に戻すと、同じURLで再び回答できます。
                </p>
              </ConfirmDialog>
            ))}
          {permissions.canDelete && (
            <ConfirmDialog
              triggerLabel={`「${child.name}」を削除`}
              triggerIcon={<TrashIcon />}
              title="この園児を削除しますか？"
              confirmLabel="削除する"
              pendingLabel="削除中…"
              variant="danger"
              onConfirm={() => deleteChild(child.id)}
              onSuccess={onDeleted}
            >
              <p className="font-bold wrap-anywhere">「{child.name}」</p>
              <p className="mt-2">
                名簿から削除します。発行したURLも使えなくなります。
              </p>
            </ConfirmDialog>
          )}
        </div>
      </div>
      <div role="alert" className="empty:hidden">
        {error && <FieldError message={error} />}
      </div>
      {message && (
        <SuccessMessage className="self-start px-2">{message}</SuccessMessage>
      )}
    </div>
  );
}
