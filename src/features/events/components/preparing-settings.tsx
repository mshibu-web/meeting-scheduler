"use client";

import { useState } from "react";
import type { SaveFailure } from "../actions";
import type { EventSettingsInput } from "../schema";
import { EventSettingsForm } from "./event-settings-form";
import { StartCollectingSection } from "./start-collecting-section";

type PreparingSettingsProps = {
  eventId: string;
  initialSettings: EventSettingsInput;
  childCount: number;
  onSave: (input: EventSettingsInput) => Promise<SaveFailure>;
  answerDeadline: Date;
  slotCount: number;
  blockers: string[];
};

/**
 * 準備中の案件の面談設定と、回答受付の開始。
 * 設定に保存していない変更がある間は、受付を開始させない（保存済みの設定で開始するため）。
 */
export function PreparingSettings({
  eventId,
  initialSettings,
  childCount,
  onSave,
  answerDeadline,
  slotCount,
  blockers,
}: PreparingSettingsProps) {
  const [hasUnsavedSettings, setHasUnsavedSettings] = useState(false);
  return (
    <>
      <EventSettingsForm
        initialSettings={initialSettings}
        childCount={childCount}
        onSave={onSave}
        onDirtyChange={setHasUnsavedSettings}
      />
      <div className="mt-10 border-t border-border pt-6">
        <StartCollectingSection
          eventId={eventId}
          answerDeadline={answerDeadline}
          slotCount={slotCount}
          childCount={childCount}
          blockers={blockers}
          hasUnsavedSettings={hasUnsavedSettings}
        />
      </div>
    </>
  );
}
