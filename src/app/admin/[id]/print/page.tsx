import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/features/auth/queries";
import { BackToEventList } from "@/features/events/components/back-to-event-list";
import { PrintSchedule } from "@/features/schedule/components/print-schedule";
import { getSchedule } from "@/features/schedule/queries";

export const metadata: Metadata = { title: "日程表" };

/** 確定した面談の日程表（ブラウザの印刷機能で出力する）。 */
export default async function PrintPage({
  params,
}: PageProps<"/admin/[id]/print">) {
  await requireAdmin();
  const { id } = await params;
  const schedule = await getSchedule(id, new Date());

  if (!schedule.isConfirmed) {
    return (
      <div className="flex flex-col items-start gap-3">
        <BackToEventList />
        <h1 className="text-2xl font-bold">日程表</h1>
        <p>
          {schedule.status === "ended"
            ? "日程を確定する前に終了したため、日程表はありません。"
            : "日程を確定すると、日程表を印刷できます。"}
        </p>
        <Link
          href={`/admin/${schedule.eventId}/schedule`}
          className="font-bold text-primary underline"
        >
          日程調整に戻る
        </Link>
      </div>
    );
  }
  return (
    <>
      <div className="mb-3 print:hidden">
        <BackToEventList />
      </div>
      <PrintSchedule schedule={schedule} />
    </>
  );
}
