import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { addDays, addMonths, listWeeks } from "@/domain/datetime/calendar";
import { getHolidayName } from "@/domain/datetime/holidays";
import { fromJst, toJstDate } from "@/domain/datetime/jst";
import { formatFullDate, formatMonth } from "@/lib/format";
import { Button } from "./button";

const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"];

/** 日曜・祝日はレッド、土曜はブルー（祝日の土曜はレッド）。文字色だけを変える。 */
function getDayColor(weekday: number, isHoliday: boolean): string {
  if (weekday === 0 || isHoliday) return "text-danger";
  if (weekday === 6) return "text-primary";
  // ボタンは親の文字色を引き継がないため、平日も指定する。
  return "text-foreground";
}

/** キーを押したときの、選択位置の移動先。 */
const KEY_MOVES: Record<string, (date: string) => string> = {
  ArrowLeft: (date) => addDays(date, -1),
  ArrowRight: (date) => addDays(date, 1),
  ArrowUp: (date) => addDays(date, -7),
  ArrowDown: (date) => addDays(date, 7),
  PageUp: (date) => addMonths(date, -1),
  PageDown: (date) => addMonths(date, 1),
};

type CalendarProps = {
  /** 選択中の日付（未選択なら空文字） */
  value: string;
  /** 未選択のときに、最初に表示する日付（省略すると今日） */
  defaultDate?: string;
  onSelect: (date: string) => void;
};

/** 1か月分のカレンダー。開いたときに表示する（サーバー側では表示しない）。 */
export function Calendar({ value, defaultDate, onSelect }: CalendarProps) {
  const [today] = useState(() => toJstDate(new Date()));
  const [current, setCurrent] = useState(value || defaultDate || today);
  const gridRef = useRef<HTMLTableElement>(null);
  const shouldFocus = useRef(true);
  const month = current.slice(0, 7);

  // 開いたときと、キーで移動したときだけ、その日にフォーカスする。
  useEffect(() => {
    if (!shouldFocus.current) return;
    shouldFocus.current = false;
    gridRef.current
      ?.querySelector<HTMLElement>(`[data-date="${current}"]`)
      ?.focus();
  }, [current]);

  function handleKeyDown(event: KeyboardEvent) {
    const move = KEY_MOVES[event.key];
    if (!move) return;
    event.preventDefault();
    shouldFocus.current = true;
    setCurrent(move(current));
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <Button
          variant="arrow"
          aria-label="前の月"
          onClick={() => setCurrent(addMonths(current, -1))}
        >
          <ChevronIcon path="M15 5l-7 7 7 7" />
        </Button>
        <p aria-live="polite" className="text-lg font-bold">
          {formatMonth(fromJst(current))}
        </p>
        <Button
          variant="arrow"
          aria-label="次の月"
          onClick={() => setCurrent(addMonths(current, 1))}
        >
          <ChevronIcon path="M9 5l7 7-7 7" />
        </Button>
      </div>
      <table ref={gridRef} className="w-full table-fixed text-center">
        <thead>
          <tr>
            {WEEKDAYS.map((weekday, index) => (
              <th
                key={weekday}
                scope="col"
                className={`py-1 text-sm ${getDayColor(index, false)}`}
              >
                {weekday}
              </th>
            ))}
          </tr>
        </thead>
        <tbody onKeyDown={handleKeyDown}>
          {listWeeks(month).map((week, index) => (
            <tr key={index}>
              {week.map((date, weekday) => (
                <td key={weekday} className="p-0">
                  {date && (
                    <DayButton
                      date={date}
                      weekday={weekday}
                      isSelected={date === value}
                      isToday={date === today}
                      isFocusTarget={date === current}
                      onSelect={onSelect}
                    />
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type DayButtonProps = {
  date: string;
  /** 0（日曜）〜6（土曜） */
  weekday: number;
  isSelected: boolean;
  isToday: boolean;
  /** Tabキーで移動できる日（カレンダーの中で1日だけ） */
  isFocusTarget: boolean;
  onSelect: (date: string) => void;
};

function DayButton({
  date,
  weekday,
  isSelected,
  isToday,
  isFocusTarget,
  onSelect,
}: DayButtonProps) {
  const holidayName = getHolidayName(date);
  const dayColor = getDayColor(weekday, holidayName !== null);
  // 土曜の青は、マウスを重ねたときの淡いブルーの背景では4.5:1に届かない（約4.0:1）ため、濃い青にする（約5.8:1）。
  const hoverColor =
    dayColor === "text-primary" ? "hover:text-primary-hover" : "";
  // 選択中は白文字、今日はピンクの背景で、色付きの文字では読みにくいため紺のままにする。
  const color = isSelected
    ? "bg-primary font-bold text-surface"
    : isToday
      ? "bg-accent font-bold text-foreground hover:bg-primary-soft"
      : `hover:bg-primary-soft ${dayColor} ${hoverColor}`;
  return (
    <button
      type="button"
      data-date={date}
      tabIndex={isFocusTarget ? 0 : -1}
      aria-label={[
        formatFullDate(fromJst(date)),
        holidayName,
        isToday && "今日",
      ]
        .filter(Boolean)
        .join(" ")}
      title={holidayName ?? undefined}
      aria-pressed={isSelected}
      // 祝日の有無で数字の位置が変わらないよう、「祝」の行を常に確保する。
      className={`flex h-11 w-full flex-col items-center gap-1 rounded-lg pt-2 leading-none focus-visible:outline-3 focus-visible:outline-primary ${color}`}
      onClick={() => onSelect(date)}
    >
      <span className={isToday ? "underline underline-offset-4" : ""}>
        {Number(date.slice(8))}
      </span>
      {/* 祝日は、色ではなく文字で示す（名称は読み上げと、マウスを重ねたときに伝える）。 */}
      <span aria-hidden="true" className="h-3 text-xs font-bold">
        {holidayName && "祝"}
      </span>
    </button>
  );
}

function ChevronIcon({ path }: { path: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-6"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={path} />
    </svg>
  );
}
