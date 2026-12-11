import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";
import { requireAdmin } from "@/features/auth/queries";
import { EventCard } from "@/features/events/components/event-card";
import { SavedMessage } from "@/features/events/components/saved-message";
import { listEvents } from "@/features/events/queries";

export const metadata: Metadata = { title: "ダッシュボード" };

export default async function DashboardPage({
  searchParams,
}: PageProps<"/admin">) {
  await requireAdmin();
  const { saved } = await searchParams;
  const now = new Date();
  const events = await listEvents(now);

  return (
    <>
      {/* 下の余白に「保存しました」を重ねて表示する。 */}
      <div className="relative mb-12 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">ダッシュボード</h1>
        {saved && <SavedMessage key={String(saved)} />}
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
