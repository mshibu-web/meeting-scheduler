import { ButtonLink } from "@/components/ui/button";
import { formatDateTime } from "@/lib/format";
import type { EventSummary } from "../queries";
import { getNextAction, STATUS_LABELS } from "../status";
import { SlotShortageWarning } from "./slot-shortage-warning";

export function EventCard({ event, now }: { event: EventSummary; now: Date }) {
  const isEnded = event.status === "ended";

  return (
    <article className="flex flex-col gap-3 rounded-2xl border-t-4 border-brand bg-surface p-6 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 className="text-lg font-bold wrap-anywhere">{event.title}</h2>
        <span className="rounded-full bg-primary-soft px-3 py-1 text-sm font-bold">
          {STATUS_LABELS[event.status]}
        </span>
      </div>
      <p className="wrap-anywhere">{event.className}</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-muted">回答締切</dt>
        <dd>{formatDateTime(event.answerDeadline)}</dd>
        <dt className="text-muted">回答数</dt>
        <dd>
          {event.responseCount} / {event.childCount}人
        </dd>
        <dt className="text-muted">面談枠</dt>
        <dd>{event.slotCount}個</dd>
        {!isEnded && (
          <>
            <dt className="text-muted">自動終了の予定</dt>
            <dd>{formatDateTime(event.autoEndAt)}</dd>
          </>
        )}
      </dl>
      {event.status === "preparing" && (
        <SlotShortageWarning
          slotCount={event.slotCount}
          childCount={event.childCount}
        />
      )}
      <p>
        <span className="font-bold">次にやること：</span>
        {getNextAction(event.status, event.answerDeadline, now)}
      </p>
      <div className="mt-auto">
        <ButtonLink href={`/admin/${event.id}/settings`} variant="secondary">
          設定を開く
        </ButtonLink>
      </div>
    </article>
  );
}
