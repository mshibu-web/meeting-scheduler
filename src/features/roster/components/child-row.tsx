"use client";

import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialogPanel } from "@/components/ui/confirm-dialog";
import { FieldError } from "@/components/ui/field-error";
import { RowMenu, type RowMenuItem } from "@/components/ui/row-menu";
import { SuccessMessage } from "@/components/ui/success-message";
import { useAction } from "@/components/ui/use-action";
import { WarningMessage } from "@/components/ui/warning-message";
import {
  useChildLinkCells,
  type ChildLinkProps,
} from "@/features/links/components/child-link-cells";
import { deleteChild, setChildExcluded } from "../actions";
import type { RosterPermissions } from "../permissions";
import type { RosterChild } from "../queries";
import { AnswerChoices } from "./answer-choices";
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
  /** 対象外にした後（呼び出し側で、この園児の一時的な状態を片付ける） */
  onExcluded: () => void;
  /** 名前の修正に、保存していない変更があるか（画面を離れる前の確認に使う） */
  onNameDirtyChange: (childId: string, isDirty: boolean) => void;
  /** 個別URLの操作。URLを扱えない状態（終了後）なら null。 */
  link: ChildLinkProps | null;
};

/** URLを扱えない行で、フックに渡す空の値（フックは条件によらず呼ぶ必要がある）。 */
const NO_LINK: ChildLinkProps = {
  guide: null,
  onDraftChange: () => {},
  onSaveDraft: () => {},
  onIssue: async () => {},
};

/** 表のセルの余白（スマホでは表をやめ、行ごとのカードとして並べる）。 */
const CELL = "px-3 py-2 align-middle max-sm:block max-sm:p-0";

/**
 * 名簿の表の1人分（園児名｜個別案内｜配布済み｜操作）と、その下の補足の行。
 * 名前の修正・対象外・削除と、URLの発行・再発行は「…」メニューにまとめる。
 */
export function ChildRow({
  child,
  number,
  permissions,
  message,
  onDone,
  onDeleted,
  onExcluded,
  onNameDirtyChange,
  link,
}: ChildRowProps) {
  const [isEditing, setIsEditing] = useState(false);
  // 25〜30人でも一覧しやすいよう、回答の内容は「確認」を押したときだけ出す。
  const [isAnswerOpen, setIsAnswerOpen] = useState(false);
  const answerId = useId();
  const hasAnswer = child.choices.length > 0;
  const include = useAction();
  const excludeRef = useRef<HTMLDialogElement>(null);
  const deleteRef = useRef<HTMLDialogElement>(null);
  const cells = useChildLinkCells(child, link ?? NO_LINK, onDone);
  const showsLinks = link !== null;

  if (isEditing) {
    return (
      <tbody className="border-t border-divider first:border-t-0 max-sm:block">
        <tr className="max-sm:block">
          <td colSpan={4} className="px-3 py-2 max-sm:block">
            <ChildNameEditor
              child={child}
              number={number}
              onCancel={() => setIsEditing(false)}
              onSaved={() => {
                setIsEditing(false);
                onDone("名前を修正しました");
              }}
              onDirtyChange={onNameDirtyChange}
            />
          </td>
        </tr>
      </tbody>
    );
  }

  const menuItems: RowMenuItem[] = [
    ...(showsLinks ? cells.menuItems : []),
    ...(permissions.canRename
      ? [
          {
            label: "名前を修正",
            ariaLabel: `「${child.name}」の名前を修正`,
            onSelect: () => setIsEditing(true),
          },
        ]
      : []),
    ...(permissions.canAdd
      ? [
          child.isExcluded
            ? {
                label: "対象に戻す",
                ariaLabel: `「${child.name}」を対象に戻す`,
                onSelect: () =>
                  include.run(
                    () => setChildExcluded(child.id, false),
                    () => onDone("対象に戻しました"),
                  ),
              }
            : {
                label: "対象外にする",
                ariaLabel: `「${child.name}」を対象外にする`,
                onSelect: () => excludeRef.current?.showModal(),
              },
        ]
      : []),
    ...(permissions.canDelete
      ? [
          {
            label: "削除",
            ariaLabel: `「${child.name}」を削除`,
            isDanger: true,
            onSelect: () => deleteRef.current?.showModal(),
          },
        ]
      : []),
  ];

  const showsAnswer = hasAnswer && isAnswerOpen;
  const hasDetails =
    showsAnswer ||
    (showsLinks && cells.hasVisibleDetails) ||
    include.error ||
    message;

  return (
    <tbody className="border-t border-divider first:border-t-0 max-sm:block max-sm:px-3 max-sm:py-3">
      <tr className="max-sm:grid max-sm:grid-cols-[minmax(0,1fr)_auto] max-sm:items-center max-sm:gap-x-3 max-sm:gap-y-2">
        <td className={`${CELL} max-sm:col-start-1 max-sm:row-start-1`}>
          <div className="flex items-center gap-3">
            <span className="w-6 shrink-0 text-right text-sm text-muted tabular-nums">
              {number}
            </span>
            <span
              data-testid="child-name"
              className={`min-w-0 font-bold wrap-anywhere ${child.isExcluded ? "text-muted line-through" : ""}`}
            >
              {child.name}
            </span>
            <ChildStatus child={child} />
            {hasAnswer && (
              <div className="w-20 shrink-0">
                <Button
                  variant="secondary"
                  size="compact"
                  aria-label={`「${child.name}」の回答を確認`}
                  aria-expanded={isAnswerOpen}
                  // 閉じているときは一覧がないため、開いているときだけ参照する。
                  aria-controls={isAnswerOpen ? answerId : undefined}
                  onClick={() => setIsAnswerOpen(!isAnswerOpen)}
                >
                  確認 {isAnswerOpen ? "▲" : "▼"}
                </Button>
              </div>
            )}
          </div>
        </td>
        <td className={`${CELL} max-sm:col-start-1 max-sm:row-start-2`}>
          {showsLinks && cells.guide}
        </td>
        <td
          className={`${CELL} text-center max-sm:col-start-2 max-sm:row-start-2 max-sm:text-right`}
        >
          {showsLinks && cells.distributed}
        </td>
        <td
          className={`${CELL} text-right max-sm:col-start-2 max-sm:row-start-1`}
        >
          <RowMenu label={`「${child.name}」の操作`} items={menuItems} />
          {showsLinks && cells.dialogs}
          <ConfirmDialogPanel
            dialogRef={excludeRef}
            title={`「${child.name}」を対象外にしますか？`}
            confirmLabel="対象外にする"
            pendingLabel="処理中…"
            onConfirm={() => setChildExcluded(child.id, true)}
            onSuccess={() => {
              onExcluded();
              onDone("対象外にしました");
            }}
          >
            <p>
              自動調整と回答率の計算から除き、個別URLでは回答できなくなります。
            </p>
            <p>
              回答した内容は残ります。対象に戻すと、同じURLで再び回答できます。
            </p>
          </ConfirmDialogPanel>
          <ConfirmDialogPanel
            dialogRef={deleteRef}
            title="この園児を削除しますか？"
            confirmLabel="削除する"
            pendingLabel="削除中…"
            tone="danger"
            onConfirm={() => deleteChild(child.id)}
            onSuccess={onDeleted}
          >
            <p className="font-bold wrap-anywhere">「{child.name}」</p>
            <WarningMessage>
              <p>
                名簿から削除し、発行したURLも使えなくなります。元に戻すことはできません。
              </p>
            </WarningMessage>
          </ConfirmDialogPanel>
        </td>
      </tr>
      {/* URL・理由・個別の編集欄・結果の表示。何もなければ余白を付けない。 */}
      <tr className="max-sm:block">
        <td
          colSpan={4}
          className={
            hasDetails
              ? "px-3 pb-2 pl-12 max-sm:block max-sm:p-0 max-sm:pt-2"
              : "p-0 max-sm:block"
          }
        >
          <div className="flex flex-col items-start gap-2">
            {showsAnswer && <AnswerChoices id={answerId} child={child} />}
            {showsLinks && cells.details}
            <div role="alert" className="empty:hidden">
              {include.error && <FieldError message={include.error} />}
            </div>
            {message && (
              <SuccessMessage className="px-2">{message}</SuccessMessage>
            )}
          </div>
        </td>
      </tr>
    </tbody>
  );
}
