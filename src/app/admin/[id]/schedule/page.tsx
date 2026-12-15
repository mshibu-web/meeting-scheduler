import type { Metadata } from "next";
import { ResetOnNavigation } from "@/components/ui/reset-on-navigation";
import { getPurgeAt } from "@/domain/datetime/expiry";
import { requireAdmin } from "@/features/auth/queries";
import { DeleteEndedEventSection } from "@/features/events/components/delete-ended-event-section";
import { EndEventSection } from "@/features/events/components/end-event-section";
import { EventTabs } from "@/features/events/components/event-tabs";
import { canEnd } from "@/features/events/status";
import { ScheduleContent } from "@/features/schedule/components/schedule-content";
import { getSchedule } from "@/features/schedule/queries";
import { countRemainingMeetings } from "@/features/schedule/remaining-meetings";

export const metadata: Metadata = { title: "日程調整" };

export default async function SchedulePage({
  params,
}: PageProps<"/admin/[id]/schedule">) {
  await requireAdmin();
  const { id } = await params;
  const now = new Date();
  const schedule = await getSchedule(id, now);

  return (
    <>
      <EventTabs
        eventId={schedule.eventId}
        title={schedule.title}
        current="schedule"
      />
      <h1 className="mb-6 text-2xl font-bold">日程調整</h1>
      <ResetOnNavigation>
        <ScheduleContent schedule={schedule} now={now} />
        {canEnd(schedule.status) && (
          <EndEventSection
            eventId={schedule.eventId}
            title={schedule.title}
            isConfirmed={schedule.isConfirmed}
            remainingMeetingCount={
              schedule.isConfirmed
                ? countRemainingMeetings(schedule.children, schedule.slots, now)
                : 0
            }
            purgeAt={getPurgeAt(now)}
          />
        )}
        {schedule.status === "ended" && (
          <DeleteEndedEventSection
            eventId={schedule.eventId}
            title={schedule.title}
            childCount={schedule.children.length}
            responseCount={
              schedule.children.filter((child) => child.hasResponded).length
            }
            hasPrintableSchedule={schedule.isConfirmed}
            purgeAt={schedule.purgeAt}
          />
        )}
      </ResetOnNavigation>
    </>
  );
}
