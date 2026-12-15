"use client";

import { useFeedback } from "@/components/ui/use-feedback";
import { useUnsavedWarning } from "@/components/ui/use-unsaved-warning";
import type { FeedbackTarget } from "./feedback-target";

import { unstable_rethrow } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  useTransition,
  type FormEvent,
  type ReactNode,
} from "react";
import { Button } from "@/components/ui/button";
import { FieldRow } from "@/components/ui/field-row";
import { TextField } from "@/components/ui/text-field";
import { useHydrated } from "@/components/ui/use-hydrated";
import { buildTimeline } from "@/domain/slots/timeline";
import type { SaveFailure } from "../actions";
import { getPeriodFeedback } from "../feedback";
import { MAX_CHILDREN, parsePlannedChildCount } from "../headcount";
import type { EventSettingsInput } from "../schema";
import { validateEventSettings } from "../validate-settings";
import { DeadlineField } from "./deadline-field";
import { SaveStatus } from "./save-status";
import { ScheduleFields } from "./schedule-fields";
import { SettingsSummary } from "./settings-summary";
import { useMeetingPeriod } from "./use-meeting-period";

type EventSettingsFormProps = {
  initialSettings: EventSettingsInput;
  childCount: number;
  onSave: (input: EventSettingsInput) => Promise<SaveFailure>;
  /** 保存していない変更があるかどうか（回答受付の開始を止めるのに使う） */
  onDirtyChange?: (isDirty: boolean) => void;
};

const UNEXPECTED_ERROR_MESSAGE =
  "保存できませんでした。通信状況を確認して、もう一度お試しください。";

/** 面談の設定。入力中の内容から、希望時間帯と面談枠の数をその場で表示する。 */
export function EventSettingsForm({
  initialSettings,
  childCount,
  onSave,
  onDirtyChange,
}: EventSettingsFormProps) {
  const hydrated = useHydrated();
  const [settings, setSettings] = useState(initialSettings);
  const [savedSettings, setSavedSettings] = useState(initialSettings);
  const [failure, setFailure] = useState<SaveFailure>({});
  const [pending, startTransition] = useTransition();
  const feedback = useFeedback<FeedbackTarget>();
  const { errors = {}, formError } = failure;
  const hasErrors = Object.keys(errors).length > 0;

  const minutes = {
    meetingMinutes: Number(settings.meetingMinutes),
    bufferMinutes: Number(settings.bufferMinutes),
    windowMinutes: Number(settings.windowMinutes),
  };
  const timelines = settings.days.map((day) => buildTimeline(day, minutes));

  function changeSettings(changed: EventSettingsInput) {
    setSettings(changed);
    // 誤りを指摘した後は、直した欄の表示がすぐ消えるよう、入力のたびに調べ直す。
    if (failure.errors) {
      const result = validateEventSettings(changed, new Date());
      setFailure({ errors: "errors" in result ? result.errors : {} });
    }
  }

  const periodRef = useRef<HTMLFieldSetElement>(null);
  const periodState = useMeetingPeriod(
    settings.days,
    (days) => changeSettings({ ...settings, days }),
    (days) =>
      feedback.showFeedback("period", getPeriodFeedback({ ...settings, days })),
  );

  const hasUnsavedChanges =
    periodState.isUnreflected ||
    JSON.stringify(settings) !== JSON.stringify(savedSettings);
  useUnsavedWarning(hasUnsavedChanges);
  useEffect(() => {
    onDirtyChange?.(hasUnsavedChanges);
  }, [hasUnsavedChanges, onDirtyChange]);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (periodState.isUnreflected) {
      // 変更前の実施日のまま保存しないよう、期間の欄へ案内する。
      periodRef.current?.scrollIntoView({ block: "center" });
      periodRef.current?.focus({ preventScroll: true });
      return;
    }
    setFailure({});
    startTransition(async () => {
      try {
        setFailure(await onSave(settings));
      } catch (error) {
        try {
          // 保存できると一覧へ移動する（redirect）。これは失敗として扱わない。
          unstable_rethrow(error);
        } catch (redirectError) {
          setSavedSettings(settings);
          throw redirectError;
        }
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
        changeSettings({ ...settings, [name]: event.target.value }),
    };
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      {/* JavaScriptの準備が終わるまでは、操作しても反映されないため無効にする。 */}
      {/* PCでは、右の列に「まとめ」を固定する。スマートフォンでは日程の下に並ぶ。 */}
      <fieldset
        disabled={!hydrated}
        className="grid min-w-0 grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]"
      >
        <Section title="基本">
          <TextField label="面談名" required {...field("title")} />
          <FieldRow>
            <TextField label="クラス名" required {...field("className")} />
            <TextField
              label="対象人数（予定・人）"
              type="number"
              min={1}
              max={MAX_CHILDREN}
              required
              {...field("plannedChildCount")}
            />
          </FieldRow>
          <DeadlineField
            value={settings.answerDeadline}
            error={errors.answerDeadline}
            onChange={(answerDeadline) =>
              changeSettings({ ...settings, answerDeadline })
            }
          />
        </Section>

        <Section title="日程">
          <ScheduleFields
            settings={settings}
            timelines={timelines}
            errors={errors}
            periodState={periodState}
            periodRef={periodRef}
            feedback={feedback}
            onChange={changeSettings}
          />
          <p role="status" className="sr-only">
            {feedback.feedbackMessage}
          </p>
        </Section>

        <SettingsSummary
          timelines={timelines}
          plannedChildCount={parsePlannedChildCount(settings.plannedChildCount)}
          childCount={childCount}
          requiredChoices={Number(settings.requiredChoices)}
          maxChoices={Number(settings.maxChoices)}
        />

        <Section title="回答条件">
          <FieldRow>
            <TextField
              label="最大回答数（件）"
              hint="保護者が選べる希望時間帯の数。1〜5件。"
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
          </FieldRow>
        </Section>

        <div className="flex flex-col items-start gap-4">
          <SaveStatus
            isUnreflected={periodState.isUnreflected}
            hasUnsavedChanges={hasUnsavedChanges}
          />
          {(formError || hasErrors) && (
            <p role="alert" className="font-bold text-danger">
              <span aria-hidden="true">⚠ </span>
              {formError ??
                "入力内容に誤りがあります。各項目を確認してください。"}
            </p>
          )}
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
    <section className="flex flex-col gap-4 rounded-2xl bg-surface p-4 shadow-sm sm:p-6">
      <h2 className="text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}
