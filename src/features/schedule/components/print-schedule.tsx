import Link from "next/link";
import { groupByJstDate } from "@/domain/datetime/jst";
import { formatDate, formatTimeRange } from "@/lib/format";
import type { Schedule } from "../queries";
import { PrintButton } from "./print-button";

/**
 * 印刷用の日程表：日付ごとの「時刻｜園児名」。
 * 職員で共有・掲示することを考え、希望順位などは載せない（管理画面だけで確認する）。
 */
export function PrintSchedule({ schedule }: { schedule: Schedule }) {
  const childBySlot = new Map(
    schedule.children.flatMap((child) =>
      child.assignment ? [[child.assignment.slotId, child.name] as const] : [],
    ),
  );
  const days = groupByJstDate(
    schedule.slots.filter((slot) => childBySlot.has(slot.id)),
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <PrintButton />
        <Link
          href={`/admin/${schedule.eventId}/schedule`}
          className="font-bold text-primary underline"
        >
          日程調整に戻る
        </Link>
      </div>
      <div className="flex flex-col gap-1">
        <p className="text-muted">{schedule.className}</p>
        <h1 className="text-2xl font-bold wrap-anywhere">
          {schedule.title} 日程表
        </h1>
      </div>
      {days.map(({ date, slots }) => (
        <table
          key={date}
          className="w-full max-w-2xl border-collapse break-inside-avoid bg-surface text-left"
        >
          <caption className="mb-1 text-left text-lg font-bold">
            {formatDate(slots[0]!.startsAt)}
          </caption>
          <thead>
            <tr>
              <th scope="col" className="w-40 border border-border px-3 py-2">
                時刻
              </th>
              <th scope="col" className="border border-border px-3 py-2">
                園児名
              </th>
            </tr>
          </thead>
          <tbody>
            {slots.map((slot) => (
              <tr key={slot.id}>
                <td className="border border-border px-3 py-2 tabular-nums">
                  {formatTimeRange(slot)}
                </td>
                <td className="border border-border px-3 py-2 wrap-anywhere">
                  {childBySlot.get(slot.id)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ))}
    </div>
  );
}
