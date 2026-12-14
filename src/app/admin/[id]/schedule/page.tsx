import type { Metadata } from "next";
import { ResetOnNavigation } from "@/components/ui/reset-on-navigation";
import { requireAdmin } from "@/features/auth/queries";
import { EventTabs } from "@/features/events/components/event-tabs";
import { ScheduleContent } from "@/features/schedule/components/schedule-content";
import { getSchedule } from "@/features/schedule/queries";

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
      </ResetOnNavigation>
    </>
  );
}
