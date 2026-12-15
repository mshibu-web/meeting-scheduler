import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";
import { requireAdmin } from "@/features/auth/queries";
import { EventCard } from "@/features/events/components/event-card";
import { FlashMessage } from "@/features/events/components/flash-message";
import { listEvents } from "@/features/events/queries";

export const metadata: Metadata = { title: "ダッシュボード" };

export default async function DashboardPage({
  searchParams,
}: PageProps<"/admin">) {
  await requireAdmin();
  const { saved, deleted } = await searchParams;
  const now = new Date();
  const events = await listEvents(now);

  return (
    <>
      {/* 下の余白に「保存しました」を重ねて表示する（削除したときも同じ場所）。 */}
      <div className="relative mb-12 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">ダッシュボード</h1>
        {saved && <FlashMessage key={String(saved)} />}
        {deleted && (
          <FlashMessage key={String(deleted)}>案件を削除しました</FlashMessage>
        )}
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
