"use client";

import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { SuccessMessage } from "@/components/ui/success-message";
import { useAction } from "@/components/ui/use-action";
import { useHydrated } from "@/components/ui/use-hydrated";
import { saveGuideTemplate } from "../actions";
import {
  checkGuideTemplate,
  DEFAULT_GUIDE_TEMPLATE,
  renderGuideText,
} from "../guide-text";
import { PlaceholderMenu } from "./placeholder-menu";

/** プレビューのURL。実際の個別URLは、発行した直後だけ各園児の行で確かめられる。 */
const PREVIEW_URL = "（園児ごとの個別URL）";

type GuideTemplateEditorProps = {
  eventId: string;
  eventTitle: string;
  answerDeadline: Date;
  /** 保存済みの案内文（null なら初期の案内文） */
  savedTemplate: string | null;
  /** プレビューに使う園児名 */
  sampleChildName: string;
  /** 保存していない編集があるかどうか（画面を離れる前の確認に使う） */
  onDirtyChange: (isDirty: boolean) => void;
};

/** 全員に共通の案内文の編集と、プレビュー。 */
export function GuideTemplateEditor({
  eventId,
  eventTitle,
  answerDeadline,
  savedTemplate,
  sampleChildName,
  onDirtyChange,
}: GuideTemplateEditorProps) {
  const id = useId();
  const hydrated = useHydrated();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const saved = savedTemplate ?? DEFAULT_GUIDE_TEMPLATE;
  const [text, setText] = useState(saved);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const { pending, error, run } = useAction();
  const { errors, warnings } = checkGuideTemplate(text);
  const isDirty = text !== saved;

  function changeText(value: string) {
    setText(value);
    setSavedMessage(null);
    onDirtyChange(value !== saved);
  }

  /** 差し込み項目を、カーソルの位置（選択中なら、その部分）に入れる。 */
  function insertPlaceholder(placeholder: string) {
    const textarea = textareaRef.current;
    const start = textarea?.selectionStart ?? text.length;
    const end = textarea?.selectionEnd ?? text.length;
    const inserted = `{${placeholder}}`;
    changeText(text.slice(0, start) + inserted + text.slice(end));
    requestAnimationFrame(() => {
      textarea?.focus();
      const caret = start + inserted.length;
      textarea?.setSelectionRange(caret, caret);
    });
  }

  function save() {
    run(
      () => saveGuideTemplate(eventId, text),
      () => {
        onDirtyChange(false);
        setSavedMessage("案内文を保存しました");
      },
    );
  }

  const describedBy = [`${id}-hint`, errors.length > 0 && `${id}-errors`]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="flex flex-col gap-3 rounded-lg bg-surface p-4">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <label htmlFor={id} className="font-bold">
          案内文（全員に共通）
        </label>
        <span className="text-sm text-muted">
          {savedTemplate === null
            ? "初期の案内文を使用中"
            : "編集した案内文を使用中"}
        </span>
      </div>
      <p id={`${id}-hint`} className="text-sm text-muted">
        {"{園児名}"} のように {"{ }"}{" "}
        で囲んだ部分は、送るときに園児ごとの名前・回答期限・URLに自動で置き換わります。
        {"{URL}"} は消さないでください。
      </p>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-2">
          <textarea
            id={id}
            ref={textareaRef}
            rows={10}
            value={text}
            // 読み込みが終わる前に入力すると消えるため、それまでは読み取り専用にする。
            readOnly={!hydrated}
            onChange={(event) => changeText(event.target.value)}
            aria-invalid={errors.length > 0 ? true : undefined}
            aria-describedby={describedBy}
            className="min-w-0 rounded-lg border border-border bg-surface p-3 focus-visible:outline-3 focus-visible:outline-primary aria-invalid:border-2 aria-invalid:border-danger"
          />
          <PlaceholderMenu onSelect={insertPlaceholder} />
        </div>
        <section aria-labelledby={`${id}-preview`} className="min-w-0">
          <h3 id={`${id}-preview`} className="text-sm font-bold">
            プレビュー（{sampleChildName}さんの例）
          </h3>
          <pre
            data-testid="guide-preview"
            className="mt-1 rounded-lg bg-background p-3 font-sans text-sm wrap-anywhere whitespace-pre-wrap"
          >
            {renderGuideText(text, {
              childName: sampleChildName,
              eventTitle,
              answerDeadline,
              url: PREVIEW_URL,
            })}
          </pre>
        </section>
      </div>
      <div id={`${id}-errors`} className="flex flex-col gap-1 empty:hidden">
        {errors.map((message) => (
          <FieldError key={message} message={message} />
        ))}
        {warnings.map((message) => (
          <p key={message} className="text-sm text-warning">
            <span aria-hidden="true">⚠ </span>
            {message}
          </p>
        ))}
      </div>
      <div role="alert" className="empty:hidden">
        {error && <FieldError message={error} />}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button
          disabled={!hydrated || pending || !isDirty || errors.length > 0}
          onClick={save}
        >
          {pending ? "保存中…" : "案内文を保存"}
        </Button>
        {text !== DEFAULT_GUIDE_TEMPLATE && (
          <Button
            variant="secondary"
            disabled={pending}
            onClick={() => changeText(DEFAULT_GUIDE_TEMPLATE)}
          >
            初期の案内文に戻す
          </Button>
        )}
        {savedMessage && (
          <SuccessMessage className="px-2">{savedMessage}</SuccessMessage>
        )}
      </div>
    </div>
  );
}
