import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";
import { requireAdmin } from "@/features/auth/queries";
import { EventCard } from "@/features/events/components/event-card";
import { listEvents } from "@/features/events/queries";

export const metadata: Metadata = { title: "ダッシュボード" };

export default async function DashboardPage() {
  await requireAdmin();
  const now = new Date();
  const events = await listEvents(now);

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">ダッシュボード</h1>
        <ButtonLink href="/admin/new">新しい面談案件を作る</ButtonLink>
      </div>
      {events.length === 0 ? (
        <p>面談案件はまだありません。</p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {events.map((event) => (
            <EventCard key={event.id} event={event} now={now} />
          ))}
        </div>
      )}
    </>
  );
}
