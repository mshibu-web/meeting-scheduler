"use client";

import { unstable_rethrow } from "next/navigation";
import { useState, useTransition, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import { useHydrated } from "@/components/ui/use-hydrated";
import type { SaveFailure } from "../actions";
import type { EventSettingsInput } from "../schema";
import { MeetingDaysFields } from "./meeting-days-fields";
import { SlotPreview } from "./slot-preview";

type EventSettingsFormProps = {
  initialSettings: EventSettingsInput;
  childCount: number;
  onSave: (input: EventSettingsInput) => Promise<SaveFailure>;
};

const UNEXPECTED_ERROR_MESSAGE =
  "保存できませんでした。通信状況を確認して、もう一度お試しください。";

/** 面談の設定。入力中の内容から、面談枠の数をその場で表示する。 */
export function EventSettingsForm({
  initialSettings,
  childCount,
  onSave,
}: EventSettingsFormProps) {
  const hydrated = useHydrated();
  const [settings, setSettings] = useState(initialSettings);
  const [{ errors = {}, formError }, setFailure] = useState<SaveFailure>({});
  const [pending, startTransition] = useTransition();
  const hasErrors = Object.keys(errors).length > 0;

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFailure({});
    startTransition(async () => {
      try {
        setFailure(await onSave(settings));
      } catch (error) {
        // redirect() などの Next.js の内部処理は、失敗として扱わない。
        unstable_rethrow(error);
        setFailure({ formError: UNEXPECTED_ERROR_MESSAGE });
      }
    });
  }

  /** 入力欄の値・変更時の処理・エラーをまとめて渡す。 */
  function field(name: Exclude<keyof EventSettingsInput, "days">) {
    return {
      value: settings[name],
      error: errors[name],
      onChange: (event: { target: { value: string } }) =>
        setSettings({ ...settings, [name]: event.target.value }),
    };
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      {/* JavaScriptの準備が終わるまでは、操作しても反映されないため無効にする。 */}
      <fieldset disabled={!hydrated} className="flex min-w-0 flex-col gap-6">
        <Section title="基本">
          <TextField label="面談名" required {...field("title")} />
          <TextField label="クラス名" required {...field("className")} />
          <TextField
            label="回答締切"
            hint="日本時間。最初の面談枠より前の、5分単位の日時にしてください。"
            type="datetime-local"
            step={300}
            required
            {...field("answerDeadline")}
          />
        </Section>

        <Section title="日程">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="1人あたりの面談時間（分）"
              type="number"
              min={5}
              step={5}
              required
              {...field("meetingMinutes")}
            />
            <TextField
              label="面談と面談の間の準備時間（分）"
              hint="0にすると、準備時間なしになります。"
              type="number"
              min={0}
              step={5}
              required
              {...field("bufferMinutes")}
            />
          </div>
          <MeetingDaysFields
            days={settings.days}
            errors={errors}
            onChange={(days) => setSettings({ ...settings, days })}
          />
          <SlotPreview settings={settings} childCount={childCount} />
        </Section>

        <Section title="回答条件">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="最大回答数（件）"
              hint="保護者が選べる希望日時の数。1〜5件。"
              type="number"
              min={1}
              max={5}
              required
              {...field("maxChoices")}
            />
            <TextField
              label="必須回答数（件）"
              hint="多めにすると、全員の日程が決まりやすくなります。"
              type="number"
              min={1}
              max={5}
              required
              {...field("requiredChoices")}
            />
          </div>
        </Section>

        {(formError || hasErrors) && (
          <p role="alert" className="font-bold text-danger">
            <span aria-hidden="true">⚠ </span>
            {formError ??
              "入力内容に誤りがあります。各項目を確認してください。"}
          </p>
        )}
        <div>
          <Button type="submit" disabled={pending}>
            {pending ? "保存中…" : "保存する"}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-2xl bg-surface p-6 shadow-sm">
      <h2 className="text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}
