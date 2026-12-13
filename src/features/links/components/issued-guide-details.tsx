"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { SuccessMessage } from "@/components/ui/success-message";
import type { IssuedGuide } from "./use-issued-links";

/** 個別案内文の状態：共通の案内文を使用中／保存していない編集あり／個別案内文を使用中 */
type GuideStatus = "common" | "unsaved" | "personal";

const STATUS_LABELS: Record<GuideStatus, string> = {
  common: "共通の案内文を使用中",
  unsaved: "編集中（未保存）",
  personal: "個別案内文を使用中",
};

/** 発行した直後の1人分：URLと、その園児だけの個別案内文の編集欄（画面の中だけで持つ）。 */
export function IssuedGuideDetails({
  childName,
  guide,
  panelId,
  isPanelOpen,
  onDraftChange,
  onSaveDraft,
}: {
  childName: string;
  guide: IssuedGuide;
  panelId: string;
  isPanelOpen: boolean;
  onDraftChange: (draft: string) => void;
  onSaveDraft: () => void;
}) {
  const id = useId();
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const { url, commonText, personalText, text, draft, isDirty, draftErrors } =
    guide;
  const hasErrors = draftErrors.length > 0;
  const status: GuideStatus = isDirty
    ? "unsaved"
    : personalText !== undefined
      ? "personal"
      : "common";

  function change(value: string) {
    setSavedMessage(null);
    onDraftChange(value);
  }

  return (
    <>
      <p className="flex flex-wrap gap-x-3 text-xs">
        <code className="break-all">{url}</code>
        {status === "unsaved" && (
          <span className="font-bold whitespace-nowrap text-warning">
            ⚠ 未保存の変更あり
          </span>
        )}
        {status === "personal" && (
          <span className="font-bold whitespace-nowrap">
            ✎ 個別案内文を使用中
          </span>
        )}
      </p>
      {isPanelOpen && (
        <div id={panelId} className="flex w-full max-w-3xl flex-col gap-2">
          <div className="flex flex-wrap items-baseline gap-x-3">
            <label htmlFor={id} className="font-bold">
              {childName}さんの個別案内文
            </label>
            <span className="text-sm text-muted">{STATUS_LABELS[status]}</span>
          </div>
          <p id={`${id}-hint`} className="text-sm text-muted">
            この画面の中だけで保持し、画面を離れると消えます。共通の案内文を変えても上書きされません。
          </p>
          <textarea
            id={id}
            rows={9}
            value={draft}
            onChange={(event) => change(event.target.value)}
            aria-invalid={hasErrors ? true : undefined}
            aria-describedby={`${id}-hint${hasErrors ? ` ${id}-errors` : ""}`}
            className="min-w-0 rounded-lg border border-border bg-surface p-3 text-sm focus-visible:outline-3 focus-visible:outline-primary aria-invalid:border-2 aria-invalid:border-danger"
          />
          <div id={`${id}-errors`} role="alert" className="empty:hidden">
            {draftErrors.map((message) => (
              <FieldError key={message} message={message} />
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              disabled={!isDirty || hasErrors}
              onClick={() => {
                onSaveDraft();
                setSavedMessage("個別案内文を保存しました");
              }}
            >
              保存する
            </Button>
            {isDirty && (
              <Button variant="secondary" onClick={() => change(text)}>
                変更を取り消す
              </Button>
            )}
            {draft !== commonText && (
              <Button variant="secondary" onClick={() => change(commonText)}>
                共通の案内文に戻す
              </Button>
            )}
            {savedMessage && !isDirty && (
              <SuccessMessage className="px-2">{savedMessage}</SuccessMessage>
            )}
          </div>
        </div>
      )}
    </>
  );
}
