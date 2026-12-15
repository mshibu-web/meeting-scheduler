"use client";

import { useState } from "react";
import { useFeedback } from "@/components/ui/use-feedback";
import { useUnsavedWarning } from "@/components/ui/use-unsaved-warning";
import { toJstDateTime } from "@/domain/datetime/jst";
import type { EventNames } from "../running-settings";
import { EventNamesForm } from "./event-names-form";
import { ExtendDeadlineForm } from "./extend-deadline-form";

type RunningSettingsEditorProps = {
  eventId: string;
  names: EventNames;
  answerDeadline: Date;
  firstSlotAt: Date | null;
  /** 締切を延長できるか（回答受付中だけ。調整を始めた後に回答が変わると、結果と食い違うため） */
  canExtendDeadline: boolean;
};

/** 回答受付の開始後に、面談設定のうち変更できる項目。 */
export function RunningSettingsEditor({
  eventId,
  names,
  answerDeadline,
  firstSlotAt,
  canExtendDeadline,
}: RunningSettingsEditorProps) {
  const savedDeadline = toJstDateTime(answerDeadline);
  const [nameInput, setNameInput] = useState(names);
  const [deadlineInput, setDeadlineInput] = useState(savedDeadline);
  const feedback = useFeedback<"names" | "deadline">();

  const isNameDirty =
    nameInput.title !== names.title || nameInput.className !== names.className;
  const isDeadlineDirty = canExtendDeadline && deadlineInput !== savedDeadline;
  useUnsavedWarning(isNameDirty || isDeadlineDirty);

  return (
    <div className="flex max-w-2xl flex-col gap-10">
      {canExtendDeadline && (
        <ExtendDeadlineForm
          eventId={eventId}
          currentDeadline={answerDeadline}
          firstSlotAt={firstSlotAt}
          value={deadlineInput}
          isDirty={isDeadlineDirty}
          message={feedback.feedbackOf("deadline")}
          onChange={setDeadlineInput}
          onSaved={() =>
            feedback.showFeedback("deadline", "回答締切を延長しました")
          }
        />
      )}
      <EventNamesForm
        eventId={eventId}
        value={nameInput}
        isDirty={isNameDirty}
        message={feedback.feedbackOf("names")}
        onChange={setNameInput}
        onSaved={() => feedback.showFeedback("names", "名前を保存しました")}
      />
      <p role="status" className="sr-only">
        {feedback.feedbackMessage}
      </p>
    </div>
  );
}
