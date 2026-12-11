import { StatusLine } from "@/components/ui/status-line";
import { fromJst, isValidDate } from "@/domain/datetime/jst";
import { formatDate, formatFullDate } from "@/lib/format";

type MeetingPeriodProps = { dates: string[]; feedback: string | null };

/** 実施日から求めた面談期間と、実施日数。 */
export function MeetingPeriod({ dates, feedback }: MeetingPeriodProps) {
  const sorted = [...new Set(dates.filter(isValidDate))].sort();
  const first = sorted.at(0);
  const last = sorted.at(-1);
  if (!first || !last) return null;

  const isSameYear = first.slice(0, 4) === last.slice(0, 4);
  const formatLast = isSameYear ? formatDate : formatFullDate;
  return (
    <div className="rounded-lg bg-surface px-4 py-3">
      <p className="text-lg font-bold">
        {formatFullDate(fromJst(first))}
        {first !== last && `〜${formatLast(fromJst(last))}`}
      </p>
      <StatusLine message={feedback}>
        <span className="text-base text-foreground">
          実施日数：{sorted.length}日間
        </span>
      </StatusLine>
    </div>
  );
}
