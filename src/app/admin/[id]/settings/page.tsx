import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";
import { ResetOnNavigation } from "@/components/ui/reset-on-navigation";
import { requireAdmin } from "@/features/auth/queries";
import { updateEvent } from "@/features/events/actions";
import { EventTabs } from "@/features/events/components/event-tabs";
import { DeleteEventButton } from "@/features/events/components/delete-event-button";
import { getEvent } from "@/features/events/queries";
import { getStartBlockers } from "@/features/events/start-collecting";
import { PreparingSettings } from "@/features/events/components/preparing-settings";
import { RunningSettingsEditor } from "@/features/events/components/running-settings-editor";
import { STATUS_LABELS } from "@/features/events/status";

export const metadata: Metadata = { title: "面談設定" };

export default async function EventSettingsPage({
  params,
}: PageProps<"/admin/[id]/settings">) {
  await requireAdmin();
  const { id } = await params;
  const now = new Date();
  const event = await getEvent(id, now);

  return (
    <>
      <EventTabs
        eventId={event.id}
        title={event.settings.title}
        current="settings"
      />
      <h1 className="mb-6 text-2xl font-bold">面談設定</h1>
      {event.status === "preparing" ? (
        <>
          <ResetOnNavigation>
            <PreparingSettings
              eventId={event.id}
              initialSettings={event.settings}
              childCount={event.childCount}
              onSave={updateEvent.bind(null, event.id)}
              answerDeadline={event.answerDeadline}
              slotCount={event.slotCount}
              blockers={getStartBlockers(event, now)}
            />
          </ResetOnNavigation>
          <div className="mt-10 border-t border-border pt-6">
            <DeleteEventButton
              eventId={event.id}
              title={event.settings.title}
            />
          </div>
        </>
      ) : event.status === "ended" ? (
        <div className="flex flex-col items-start gap-4">
          <p>
            この案件は「{STATUS_LABELS[event.status]}
            」のため、設定を変更できません。
          </p>
          <ButtonLink href="/admin" variant="secondary">
            一覧へ戻る
          </ButtonLink>
        </div>
      ) : (
        <div className="flex flex-col gap-8">
          <p>
            この案件は「{STATUS_LABELS[event.status]}
            」のため、日程と回答条件は変更できません。
          </p>
          <ResetOnNavigation>
            <RunningSettingsEditor
              eventId={event.id}
              names={{
                title: event.settings.title,
                className: event.settings.className,
              }}
              answerDeadline={event.answerDeadline}
              firstSlotAt={event.firstSlotAt}
              canExtendDeadline={event.status === "collecting"}
            />
          </ResetOnNavigation>
        </div>
      )}
    </>
  );
}
