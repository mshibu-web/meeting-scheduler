"use client";

import { useId, useOptimistic, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialogPanel } from "@/components/ui/confirm-dialog";
import { FieldError } from "@/components/ui/field-error";
import type { RowMenuItem } from "@/components/ui/row-menu";
import { useAction } from "@/components/ui/use-action";
import { useHydrated } from "@/components/ui/use-hydrated";
import type { RosterChild } from "@/features/roster/queries";
import { setLinkDistributed } from "../actions";
import { SavedTextCopyButton } from "./saved-text-copy-button";
import { WarningMessage } from "@/components/ui/warning-message";
import {
  REISSUE_RESULT_NOTE,
  REISSUE_WARNING_DISTRIBUTED,
  REISSUE_WARNING_UNDISTRIBUTED,
} from "./messages";
import { IssuedGuideDetails } from "./issued-guide-details";
import type { IssuedGuide } from "./use-issued-links";

export type ChildLinkProps = {
  /** この画面で発行したURLと案内文（画面を離れると消える） */
  guide: IssuedGuide | null;
  /** 個別案内文の編集欄の文を変える（画面の中だけで持つ）。 */
  onDraftChange: (draft: string) => void;
  /** 編集欄の文を、個別案内文として保存する（画面の中だけで持つ）。 */
  onSaveDraft: () => void;
  onIssue: () => Promise<{ error: string } | void>;
};

/** 名簿の表の1行に置く、個別URLの部品。表の列ごとに分けて返す。 */
export type ChildLinkCells = {
  /** 「個別案内」の列：コピー・確認・編集 */
  guide: ReactNode;
  /** 「配布済み」の列：チェックボックス（未発行なら、その旨） */
  distributed: ReactNode;
  /** 「…」メニューに入れる、URLの発行・再発行 */
  menuItems: RowMenuItem[];
  /** 行の下に出す、URL・理由・個別の編集欄・エラー */
  details: ReactNode;
  /** details に画面に見える内容があるか（なければ、行の下の余白を付けない） */
  hasVisibleDetails: boolean;
  /** メニューから開く確認のダイアログ（メニューの外に置く） */
  dialogs: ReactNode;
};

const ISSUED_MESSAGE = "URLを発行しました。案内文をコピーして送ってください";

/**
 * 名簿の1人分の個別URLの操作（発行・再発行、案内文のコピーと個別の編集、配布済みの記録）。
 * 表の列に分けて置くため、部品を列ごとに返す。対象外の園児には何も出さない。
 */
export function useChildLinkCells(
  child: RosterChild,
  { guide, onDraftChange, onSaveDraft, onIssue }: ChildLinkProps,
  onDone: (message: string) => void,
): ChildLinkCells {
  const id = useId();
  const hydrated = useHydrated();
  const issue = useAction();
  const distribute = useAction();
  const reissueRef = useRef<HTMLDialogElement>(null);
  const [isPanelOpen, setIsPanelOpen] = useState(false);
  // 保存が終わるまで待たずに、チェックの状態を変える（失敗したら元に戻る）。
  const [isDistributed, setIsDistributed] = useOptimistic(
    child.linkState === "distributed",
  );

  if (child.isExcluded) {
    return {
      guide: null,
      distributed: <span className="sr-only">対象外</span>,
      menuItems: [],
      details: null,
      hasVisibleDetails: false,
      dialogs: null,
    };
  }

  const hasLink = child.linkState !== "none";
  const panelId = `${id}-panel`;
  const actionError = issue.error ?? distribute.error;
  const issueNow = () => issue.run(onIssue, () => onDone(ISSUED_MESSAGE));
  const openReissue = () => reissueRef.current?.showModal();

  /**
   * 「個別案内」の列は、URLの状態に応じて、いま使える操作だけを出す
   * （押せないボタンは出さない）。幅と高さは状態によらず同じにして、列や行がずれないようにする。
   */
  const guideCell = (
    <div className="flex h-10 w-58 items-center gap-2">
      {guide ? (
        <>
          <div className="w-24">
            <SavedTextCopyButton
              text={guide.text}
              ariaLabel={`「${child.name}」の案内文をコピー`}
              variant="primary"
              size="compact"
              unsavedCount={guide.isDirty ? 1 : 0}
              onCopied={() => onDone("案内文をコピーしました")}
            >
              コピー
            </SavedTextCopyButton>
          </div>
          <div className="w-32">
            <Button
              variant="secondary"
              size="compact"
              disabled={!hydrated}
              aria-label={`「${child.name}」の案内文を確認・編集`}
              aria-expanded={isPanelOpen}
              aria-controls={panelId}
              onClick={() => setIsPanelOpen(!isPanelOpen)}
            >
              確認・編集 {isPanelOpen ? "▲" : "▼"}
            </Button>
          </div>
        </>
      ) : !hasLink ? (
        <div className="w-32">
          <Button
            variant="secondary"
            size="compact"
            disabled={!hydrated || issue.pending}
            aria-label={`「${child.name}」のURLを発行`}
            onClick={issueNow}
          >
            {issue.pending ? "発行中…" : "URLを発行"}
          </Button>
        </div>
      ) : isDistributed ? (
        // 配布済みの状態は「配布済み」の列で示すため、ここでは理由だけを短く示す。
        // 再発行は、送り直す場合に限られるため「…」メニューにだけ置く。
        <p className="text-sm whitespace-nowrap text-muted">
          URLは再表示できません
        </p>
      ) : (
        <div className="w-32">
          <Button
            variant="secondary"
            size="compact"
            disabled={!hydrated}
            aria-label={`「${child.name}」のURLを再発行`}
            onClick={openReissue}
          >
            URLを再発行
          </Button>
        </div>
      )}
    </div>
  );

  const distributedCell = hasLink ? (
    <label className="inline-flex min-h-10 items-center gap-2 font-bold whitespace-nowrap">
      <input
        type="checkbox"
        className="size-5 accent-primary"
        checked={isDistributed}
        disabled={!hydrated || distribute.pending}
        aria-label={`「${child.name}」に配布済み`}
        onChange={(event) => {
          const checked = event.target.checked;
          distribute.run(
            () => {
              setIsDistributed(checked);
              return setLinkDistributed(child.id, checked);
            },
            () => onDone(checked ? "配布済みにしました" : "未配布に戻しました"),
          );
        }}
      />
      {/* 表の見出しが隠れるスマホでは、文字でも示す。 */}
      <span className="sm:sr-only">配布済み</span>
    </label>
  ) : (
    <span className="text-sm whitespace-nowrap text-muted">URL未発行</span>
  );

  const menuItems: RowMenuItem[] = [
    hasLink
      ? {
          label: "URLを再発行",
          ariaLabel: `「${child.name}」のURLを再発行`,
          onSelect: openReissue,
        }
      : {
          label: issue.pending ? "発行中…" : "URLを発行",
          ariaLabel: `「${child.name}」のURLを発行`,
          onSelect: issueNow,
        },
  ];

  return {
    guide: guideCell,
    distributed: distributedCell,
    menuItems,
    details: (guide || actionError) && (
      <div className="flex flex-col gap-2">
        {guide && (
          <IssuedGuideDetails
            childName={child.name}
            guide={guide}
            panelId={panelId}
            isPanelOpen={isPanelOpen}
            onDraftChange={onDraftChange}
            onSaveDraft={onSaveDraft}
          />
        )}
        {actionError && <FieldError message={actionError} />}
      </div>
    ),
    hasVisibleDetails: Boolean(guide || actionError),
    dialogs: hasLink && (
      <>
        <ConfirmDialogPanel
          dialogRef={reissueRef}
          title={`「${child.name}」のURLを再発行しますか？`}
          confirmLabel="再発行する"
          pendingLabel="発行中…"
          onConfirm={onIssue}
          onSuccess={() => onDone(ISSUED_MESSAGE)}
        >
          <WarningMessage>
            <p>
              {isDistributed
                ? REISSUE_WARNING_DISTRIBUTED
                : REISSUE_WARNING_UNDISTRIBUTED}
            </p>
          </WarningMessage>
          <p>{REISSUE_RESULT_NOTE}</p>
        </ConfirmDialogPanel>
      </>
    ),
  };
}
