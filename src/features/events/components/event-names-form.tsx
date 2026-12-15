"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { SuccessMessage } from "@/components/ui/success-message";
import { TextField } from "@/components/ui/text-field";
import { useAction } from "@/components/ui/use-action";
import { useHydrated } from "@/components/ui/use-hydrated";
import { renameEvent } from "../running-actions";
import { validateEventNames, type EventNames } from "../running-settings";

type EventNamesFormProps = {
  eventId: string;
  /** 入力中の内容（保存していない変更の確認のため、親で持つ） */
  value: EventNames;
  isDirty: boolean;
  message: string | null;
  onChange: (value: EventNames) => void;
  onSaved: () => void;
};

/** 受付開始後の、面談名・クラス名の誤字の修正。 */
export function EventNamesForm({
  eventId,
  value,
  isDirty,
  message,
  onChange,
  onSaved,
}: EventNamesFormProps) {
  const isReady = useHydrated();
  const [errors, setErrors] = useState<Partial<EventNames>>({});
  const { pending, error, run } = useAction();

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const result = validateEventNames(value);
    if ("errors" in result) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    run(
      () => renameEvent(eventId, result.names),
      () => {
        // 前後の空白を除いた、保存した内容にそろえる。
        onChange(result.names);
        onSaved();
      },
    );
  }

  return (
    <section
      aria-labelledby="event-names-heading"
      className="flex flex-col gap-3"
    >
      <h2 id="event-names-heading" className="text-xl font-bold">
        面談名・クラス名の修正
      </h2>
      <p>
        保護者の画面と、これから作る案内文に反映されます。すでに送った案内文は変わりません。
      </p>
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        {/* 準備が終わる前の入力は反映されないため、それまでは入力できないようにする。 */}
        <fieldset disabled={!isReady} className="flex min-w-0 flex-col gap-4">
          <TextField
            label="面談名"
            value={value.title}
            error={errors.title}
            onChange={(event) =>
              onChange({ ...value, title: event.target.value })
            }
          />
          <TextField
            label="クラス名"
            value={value.className}
            error={errors.className}
            onChange={(event) =>
              onChange({ ...value, className: event.target.value })
            }
          />
        </fieldset>
        <div role="alert" className="empty:hidden">
          {error && <FieldError id="event-names-error" message={error} />}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={!isReady || pending || !isDirty}>
            {pending ? "保存中…" : "名前を保存"}
          </Button>
          {message && (
            <SuccessMessage className="px-2">{message}</SuccessMessage>
          )}
        </div>
      </form>
    </section>
  );
}
