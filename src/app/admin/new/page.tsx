import type { Metadata } from "next";
import { ResetOnNavigation } from "@/components/ui/reset-on-navigation";
import { requireAdmin } from "@/features/auth/queries";
import { createEvent } from "@/features/events/actions";
import { BackToEventList } from "@/features/events/components/back-to-event-list";
import { EventSettingsForm } from "@/features/events/components/event-settings-form";
import type { EventSettingsInput } from "@/features/events/schema";
import { DEFAULT_WINDOW_MINUTES } from "@/domain/slots/settings";

export const metadata: Metadata = { title: "新しい面談案件" };

// 入力の目安となる初期値。すべて変更できる。
const INITIAL_SETTINGS: EventSettingsInput = {
  title: "",
  className: "",
  plannedChildCount: "",
  answerDeadline: "",
  meetingMinutes: "15",
  bufferMinutes: "5",
  windowMinutes: String(DEFAULT_WINDOW_MINUTES),
  maxChoices: "5",
  requiredChoices: "3",
  days: [],
};

export default async function NewEventPage() {
  await requireAdmin();

  return (
    <>
      <div className="mb-3">
        <BackToEventList />
      </div>
      <h1 className="mb-6 text-2xl font-bold">新しい面談案件</h1>
      <ResetOnNavigation>
        <EventSettingsForm
          initialSettings={INITIAL_SETTINGS}
          childCount={0}
          onSave={createEvent}
        />
      </ResetOnNavigation>
    </>
  );
}
