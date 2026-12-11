import { Button } from "@/components/ui/button";
import { fromJst } from "@/domain/datetime/jst";
import { formatDate } from "@/lib/format";
import type { Day } from "./day-fields";

type ExcludedDaysProps = { days: Day[]; onRestore: (day: Day) => void };

/** 面談期間のうち、個別に「実施しない」とした日の一覧。 */
export function ExcludedDays({ days, onRestore }: ExcludedDaysProps) {
  if (days.length === 0) return null;
  return (
    <div className="flex flex-col gap-2 rounded-lg bg-surface px-4 py-3">
      <p className="font-bold">実施しない日</p>
      <ul aria-label="実施しない日" className="flex flex-wrap gap-3">
        {days.map((day) => {
          const date = formatDate(fromJst(day.date));
          return (
            <li key={day.date} className="flex items-center gap-2">
              {date}
              <Button
                variant="secondary"
                aria-label={`${date}を実施日に戻す`}
                onClick={() => onRestore(day)}
              >
                戻す
              </Button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
