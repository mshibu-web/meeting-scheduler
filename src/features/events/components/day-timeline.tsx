import type { TimelineItem } from "@/domain/slots/timeline";

/** 1日分の面談枠と除外時間を、時刻の順に並べて表示する。 */
export function DayTimeline({ items }: { items: TimelineItem[] | null }) {
  if (!items) {
    return (
      <p className="text-sm text-muted">
        時間を正しく入力すると、ここに面談枠の時刻が表示されます。
      </p>
    );
  }
  if (!items.some(({ kind }) => kind === "slot")) {
    return (
      <p className="text-sm font-bold">
        この時間では、面談枠ができません。開始・終了の時刻を見直してください。
      </p>
    );
  }
  return (
    <ul aria-label="面談枠の開始時刻" className="flex flex-wrap gap-2">
      {items.map(({ kind, startTime, endTime }, index) =>
        kind === "slot" ? (
          <li
            key={index}
            className="rounded-md bg-primary-soft px-3 py-1 font-bold"
          >
            {startTime}
          </li>
        ) : (
          <li
            key={index}
            className="rounded-md border border-dashed border-foreground bg-accent px-3 py-1 text-sm"
          >
            除外 {startTime}〜{endTime}
          </li>
        ),
      )}
    </ul>
  );
}
