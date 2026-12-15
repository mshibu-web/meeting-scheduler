"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { SuccessMessage } from "@/components/ui/success-message";
import { useAction } from "@/components/ui/use-action";
import { useHydrated } from "@/components/ui/use-hydrated";
import { WarningMessage } from "@/components/ui/warning-message";
import { formatDateTime } from "@/lib/format";
import { extendAnswerDeadline } from "../running-actions";
import { validateDeadlineExtension } from "../running-settings";
import { DeadlineField } from "./deadline-field";

type ExtendDeadlineFormProps = {
  eventId: string;
  currentDeadline: Date;
  firstSlotAt: Date | null;
  /** 入力中の締切（保存していない変更の確認のため、親で持つ） */
  value: string;
  isDirty: boolean;
  message: string | null;
  onChange: (value: string) => void;
  onSaved: () => void;
};

/** 回答受付中の、回答締切の延長。締切を過ぎていても、日程調整を始める前なら延長できる。 */
export function ExtendDeadlineForm({
  eventId,
  currentDeadline,
  firstSlotAt,
  value,
  isDirty,
  message,
  onChange,
  onSaved,
}: ExtendDeadlineFormProps) {
  const isReady = useHydrated();
  const [inputError, setInputError] = useState<string>();
  const { pending, error, run } = useAction();

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const result = validateDeadlineExtension(
      value,
      { currentDeadline, firstSlotAt },
      new Date(),
    );
    if ("error" in result) {
      setInputError(result.error);
      return;
    }
    setInputError(undefined);
    run(() => extendAnswerDeadline(eventId, value), onSaved);
  }

  return (
    <section
      aria-labelledby="extend-deadline-heading"
      className="flex flex-col gap-3"
    >
      <h2 id="extend-deadline-heading" className="text-xl font-bold">
        回答締切の延長
      </h2>
      <p>
        今の回答締切は <strong>{formatDateTime(currentDeadline)}</strong>{" "}
        です。延長すると、保護者は新しい締切まで回答・変更できます。早めることはできません。
      </p>
      <WarningMessage>
        <p>
          すでに送った案内文の回答期限は変わりません。延長したことを、保護者にお知らせください。
        </p>
      </WarningMessage>
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        {/* 準備が終わる前の入力は反映されないため、それまでは入力できないようにする。 */}
        <fieldset disabled={!isReady} className="flex min-w-0 flex-col gap-4">
          <DeadlineField value={value} error={inputError} onChange={onChange} />
        </fieldset>
        <div role="alert" className="empty:hidden">
          {error && <FieldError id="extend-deadline-error" message={error} />}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={!isReady || pending || !isDirty}>
            {pending ? "延長中…" : "締切を延長"}
          </Button>
          {message && (
            <SuccessMessage className="px-2">{message}</SuccessMessage>
          )}
        </div>
      </form>
    </section>
  );
}
