"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialogPanel } from "@/components/ui/confirm-dialog";
import { FieldError } from "@/components/ui/field-error";
import { SuccessMessage } from "@/components/ui/success-message";
import { useAction } from "@/components/ui/use-action";
import { useHydrated } from "@/components/ui/use-hydrated";
import { WarningMessage } from "@/components/ui/warning-message";
import { SLOT_SHORTAGE_REMEDY_AFTER_START } from "@/features/events/components/slot-shortage-notice";
import { MAX_CHILDREN } from "@/features/events/headcount";
import { addChildren } from "../actions";
import { canRegister, MAX_NAME_LENGTH, parseNames } from "../names";

type AddChildrenFormProps = {
  eventId: string;
  /** 登録済みの園児の名前（対象外も含む） */
  existingNames: string[];
  /** 登録できたときに表示するメッセージ */
  message: string | null;
  onAdded: (count: number) => void;
  /** 登録していない名前があるかどうか（画面を離れる前の確認に使う） */
  onDraftChange: (hasDraft: boolean) => void;
  /**
   * 受付開始後の、面談枠の数と対象外を除いた園児の数（準備中は null）。
   * 追加で枠が足りなくなる場合は、登録の前に確かめる（面談設定を変えられないため）。
   */
  slotCapacity: { slotCount: number; activeCount: number } | null;
};

/** 園児の名前を、1行に1人ずつ登録する（1人でも、まとめてでもよい）。 */
export function AddChildrenForm({
  eventId,
  existingNames,
  message,
  onAdded,
  onDraftChange,
  slotCapacity,
}: AddChildrenFormProps) {
  const id = useId();
  const hydrated = useHydrated();
  const [text, setText] = useState("");
  const { pending, error, run } = useAction();
  const parsed = parseNames(text, existingNames);
  const count = parsed.names.length;
  const confirmRef = useRef<HTMLDialogElement>(null);
  const shortageAfterAdd = slotCapacity
    ? slotCapacity.activeCount + count - slotCapacity.slotCount
    : 0;
  const register = () => addChildren(eventId, text);
  const onRegistered = () => {
    changeText("");
    onAdded(count);
  };

  function changeText(value: string) {
    setText(value);
    onDraftChange(parseNames(value, []).names.length > 0);
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!canRegister(parsed)) return;
    if (shortageAfterAdd > 0) {
      confirmRef.current?.showModal();
      return;
    }
    run(register, onRegistered);
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <label htmlFor={id} className="font-bold">
          園児名（1行に1人）
        </label>
        <p id={`${id}-hint`} className="text-sm text-muted">
          Excelなどからコピーした名前も、そのまま貼り付けられます。空行は除きます。
        </p>
        <textarea
          id={id}
          rows={6}
          value={text}
          onChange={(event) => changeText(event.target.value)}
          aria-describedby={`${id}-hint ${id}-check`}
          aria-invalid={count > 0 && !canRegister(parsed) ? true : undefined}
          className="rounded-lg border border-border bg-surface p-3 focus-visible:outline-3 focus-visible:outline-primary aria-invalid:border-2 aria-invalid:border-danger"
        />
      </div>
      <div id={`${id}-check`} className="flex flex-col gap-1">
        {count > 0 && (
          <p>
            登録する人数：<span className="font-bold">{count}人</span>
            {parsed.blankLineCount > 0 &&
              `（空行 ${parsed.blankLineCount}行は除きます）`}
          </p>
        )}
        {parsed.tooLongNames.length > 0 && (
          <FieldError
            message={`${MAX_NAME_LENGTH}文字を超える名前があります：${parsed.tooLongNames.join("、")}`}
          />
        )}
        {parsed.exceedsLimit && (
          <FieldError
            message={`登録済みの園児と合わせて${MAX_CHILDREN}人までです（あと${Math.max(MAX_CHILDREN - existingNames.length, 0)}人）。`}
          />
        )}
        {parsed.duplicateNames.length > 0 && (
          <p className="text-sm">
            <span aria-hidden="true">ⓘ </span>
            同じ名前があります：{parsed.duplicateNames.join("、")}
            。同姓同名の場合は、そのまま登録できます（別の園児として区別します）。
          </p>
        )}
      </div>
      <FieldError message={error ?? undefined} />
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="submit"
          disabled={!hydrated || pending || !canRegister(parsed)}
        >
          {pending ? "登録中…" : count > 0 ? `${count}人を登録` : "登録"}
        </Button>
        {message && <SuccessMessage className="px-2">{message}</SuccessMessage>}
      </div>
      {slotCapacity && (
        <ConfirmDialogPanel
          dialogRef={confirmRef}
          title="面談枠が足りなくなります"
          confirmLabel={`${count}人を登録する`}
          pendingLabel="登録中…"
          onConfirm={register}
          onSuccess={onRegistered}
        >
          <WarningMessage>
            <p>
              登録すると、対象{slotCapacity.activeCount + count}人に対して
              {slotCapacity.slotCount}枠となり、{shortageAfterAdd}
              枠足りなくなります。
            </p>
          </WarningMessage>
          <p>
            回答の受付を開始した後は、面談枠を追加できません。
            {SLOT_SHORTAGE_REMEDY_AFTER_START}
          </p>
        </ConfirmDialogPanel>
      )}
    </form>
  );
}
