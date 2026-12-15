import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { formatDateTime, formatFullDate } from "@/lib/format";
import { getSlotDemand } from "../headcount";
import type { EventSummary } from "../queries";
import { getNextAction, STATUS_LABELS, type EventStatus } from "../status";
import { DeleteEventButton } from "./delete-event-button";
import { SlotShortageNotice } from "./slot-shortage-notice";

const LINK_CLASS =
  "font-bold text-primary underline underline-offset-4 hover:text-primary-hover focus-visible:outline-3 focus-visible:outline-primary";

export function EventCard({ event, now }: { event: EventSummary; now: Date }) {
  const isPreparing = event.status === "preparing";
  const nextAction = getNextAction(event, now);
  const slotDemand = getSlotDemand(
    event.status,
    event.plannedChildCount,
    event.childCount,
  );

  return (
    <article className="flex flex-col gap-4 rounded-2xl border-t-4 border-brand bg-surface p-6 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col items-start gap-2">
          <StatusBadge status={event.status} />
          <h2 className="text-xl font-bold wrap-anywhere">{event.title}</h2>
          <p className="wrap-anywhere">{event.className}</p>
        </div>
        {/* 削除できるのは準備中だけ（DBでも検査する）。 */}
        {isPreparing && (
          <DeleteEventButton eventId={event.id} title={event.title} iconOnly />
        )}
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        <dt className="text-muted">回答締切</dt>
        <dd>{formatDateTime(event.answerDeadline)}</dd>
        <dt className="text-muted">対象人数（予定）</dt>
        <dd>
          {event.plannedChildCount === null
            ? "未設定"
            : `${event.plannedChildCount}人`}
        </dd>
        <dt className="text-muted">面談枠</dt>
        <dd>{event.slotCount}枠</dd>
        <dt className="text-muted">回答数</dt>
        <dd>
          {event.responseCount} / {event.childCount}人
        </dd>
        {event.status === "ended" ? (
          <>
            <dt className="text-muted">個人情報の削除予定</dt>
            <dd>{formatFullDate(event.purgeAt)}</dd>
          </>
        ) : (
          <>
            <dt className="text-muted">自動終了の予定</dt>
            <dd>{formatDateTime(event.autoEndAt)}</dd>
          </>
        )}
      </dl>
      <nav aria-label={`「${event.title}」の画面`}>
        <ul className="flex flex-wrap gap-x-6 gap-y-2">
          <li>
            <Link className={LINK_CLASS} href={`/admin/${event.id}/settings`}>
              面談設定
            </Link>
          </li>
          <li>
            <Link className={LINK_CLASS} href={`/admin/${event.id}/responses`}>
              名簿・回答
            </Link>
          </li>
        </ul>
      </nav>
      {slotDemand && (
        <SlotShortageNotice slotCount={event.slotCount} {...slotDemand} />
      )}
      <div className="mt-auto flex flex-col items-start gap-3 rounded-lg bg-background p-4">
        <p>
          <span className="font-bold">次にやること：</span>
          {nextAction.message}
        </p>
        <ButtonLink href={nextAction.link.href}>
          {nextAction.link.label}
        </ButtonLink>
      </div>
    </article>
  );
}

function StatusBadge({ status }: { status: EventStatus }) {
  const color = status === "preparing" ? "bg-accent" : "bg-primary-soft";
  return (
    <span className={`rounded-full px-3 py-1 text-sm font-bold ${color}`}>
      {STATUS_LABELS[status]}
    </span>
  );
}
