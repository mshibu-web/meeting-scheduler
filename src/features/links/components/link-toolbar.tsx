"use client";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { FieldError } from "@/components/ui/field-error";
import { useAction } from "@/components/ui/use-action";
import { useHydrated } from "@/components/ui/use-hydrated";
import type { RosterChild } from "@/features/roster/queries";
import {
  countLinkStates,
  getIssueTargets,
  getReissueTargets,
} from "../targets";
import { WarningMessage } from "@/components/ui/warning-message";
import { REISSUE_WARNING } from "./messages";

type LinkToolbarProps = {
  roster: RosterChild[];
  isPreparing: boolean;
  onlyUndistributed: boolean;
  onFilterChange: (onlyUndistributed: boolean) => void;
  onIssue: (childIds: string[]) => Promise<{ error: string } | void>;
  onDone: (message: string) => void;
};

/** 配布の状況と、個別URLの一括発行・一括再発行・絞り込み。 */
export function LinkToolbar({
  roster,
  isPreparing,
  onlyUndistributed,
  onFilterChange,
  onIssue,
  onDone,
}: LinkToolbarProps) {
  const hydrated = useHydrated();
  const { pending, error, run } = useAction();
  const counts = countLinkStates(roster);
  const issueTargets = getIssueTargets(roster);
  const reissueTargets = getReissueTargets(roster);
  const remaining = counts.undistributed + counts.none;

  return (
    <div className="flex flex-col gap-3 rounded-lg bg-surface p-4">
      <p aria-label="配布の状況" className="flex flex-wrap gap-x-6 gap-y-1">
        <span>✓ 配布済み {counts.distributed}人</span>
        <span>● 未配布 {counts.undistributed}人</span>
        <span>− URL未発行 {counts.none}人</span>
      </p>
      {isPreparing && (
        <p className="text-sm text-muted">
          回答受付を開始するまで、保護者がURLを開いても回答できません。
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        {issueTargets.length > 0 && (
          <Button
            disabled={!hydrated || pending}
            onClick={() =>
              run(
                () => onIssue(issueTargets.map((child) => child.id)),
                () => onDone(`${issueTargets.length}人のURLを発行しました`),
              )
            }
          >
            {pending
              ? "発行中…"
              : `未発行の園児にURLを発行（${issueTargets.length}人）`}
          </Button>
        )}
        {reissueTargets.length > 0 && (
          <ConfirmDialog
            triggerLabel={`未配布のURLを再発行（${reissueTargets.length}人）`}
            title="未配布のURLを再発行しますか？"
            confirmLabel="再発行する"
            pendingLabel="発行中…"
            triggerVariant="secondary"
            onConfirm={() => onIssue(reissueTargets.map((child) => child.id))}
            onSuccess={() =>
              onDone(`${reissueTargets.length}人のURLを再発行しました`)
            }
          >
            <WarningMessage>
              <p>{REISSUE_WARNING}</p>
            </WarningMessage>
            <div>
              <p className="font-bold">
                対象：未配布かつ未回答の{reissueTargets.length}人
              </p>
              <ul className="mt-1 max-h-40 list-disc overflow-y-auto pl-6">
                {reissueTargets.map((child) => (
                  <li key={child.id} className="wrap-anywhere">
                    {child.name}
                  </li>
                ))}
              </ul>
            </div>
          </ConfirmDialog>
        )}
        <label className="flex min-h-12 items-center gap-2">
          <input
            type="checkbox"
            className="size-5 accent-primary"
            checked={onlyUndistributed}
            onChange={(event) => onFilterChange(event.target.checked)}
          />
          未配布だけ表示（残り {remaining}人）
        </label>
      </div>
      <div role="alert" className="empty:hidden">
        {error && <FieldError message={error} />}
      </div>
    </div>
  );
}
