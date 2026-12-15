import type { TimelineItem } from "@/domain/slots/timeline";

/** 1日分の希望時間帯（中の面談枠の開始時刻つき）と除外時間を、時刻の順に並べて表示する。 */
export function DayTimeline({ items }: { items: TimelineItem[] | null }) {
  if (!items) {
    return (
      <p className="text-sm text-muted">
        時間を正しく入力すると、ここに希望時間帯と面談枠の時刻が表示されます。
      </p>
    );
  }
  if (!items.some(({ kind }) => kind === "window")) {
    return (
      <p className="text-sm font-bold">
        この時間では、面談枠ができません。開始・終了の時刻を見直してください。
      </p>
    );
  }
  return (
    <ul aria-label="希望時間帯と面談枠" className="flex flex-col gap-2">
      {items.map((item) =>
        item.kind === "window" ? (
          <li
            key={`window-${item.startTime}`}
            className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md border border-border p-2"
          >
            <span className="font-bold">
              {item.startTime}〜{item.endTime}
              <span className="ml-2 text-primary">{item.slots.length}枠</span>
            </span>
            <ul
              aria-label={`${item.startTime}〜${item.endTime}の面談枠の開始時刻`}
              className="flex flex-wrap gap-2"
            >
              {item.slots.map((slot) => (
                <li
                  key={slot.startTime}
                  className="rounded-md bg-primary-soft px-3 py-1 font-bold"
                >
                  {slot.startTime}
                </li>
              ))}
            </ul>
          </li>
        ) : (
          <li
            key={`break-${item.startTime}-${item.endTime}`}
            className="self-start rounded-md border border-dashed border-foreground bg-accent px-3 py-1 text-sm"
          >
            除外 {item.startTime}〜{item.endTime}
          </li>
        ),
      )}
    </ul>
  );
}
