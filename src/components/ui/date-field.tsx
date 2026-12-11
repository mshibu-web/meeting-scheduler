import {
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
} from "react";
import { isValidDate } from "@/domain/datetime/jst";
import { Calendar } from "./calendar";
import { TextField } from "./text-field";

type DateFieldProps = {
  label: string;
  /** "2027-01-18" の形。未入力は空文字。 */
  value: string;
  error?: string;
  required?: boolean;
  /** 未入力のときに、カレンダーで最初に表示する日付 */
  defaultDate?: string;
  onChange: (value: string) => void;
};

/**
 * 日付の入力欄。キーボードでの入力と検証は、ブラウザ標準の日付欄を使う。
 * カレンダーは、マウスで操作する端末では自作のものを、タッチで操作する端末ではOS標準のものを使う。
 */
export function DateField({
  label,
  value,
  error,
  required,
  defaultDate,
  onChange,
}: DateFieldProps) {
  const id = useId();
  const anchorName = `--date-${id}`;
  const popoverRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  // 標準のカレンダーが重ねて開かないよう、開く操作を止める。
  function handleKeyDown(event: KeyboardEvent) {
    const opensPicker =
      event.key === " " ||
      event.key === "F4" ||
      (event.altKey && event.key === "ArrowDown");
    if (!opensPicker || !isMouseDevice()) return;
    event.preventDefault();
    popoverRef.current?.showPopover();
  }

  function handleClick(event: MouseEvent) {
    if (isMouseDevice()) event.preventDefault();
  }

  return (
    <TextField
      label={label}
      type="date"
      required={required}
      value={value}
      error={error}
      onKeyDown={handleKeyDown}
      onClick={handleClick}
      onChange={({ target }) => onChange(target.value)}
      trailing={
        <>
          <button
            type="button"
            popoverTarget={id}
            aria-label={`${label}のカレンダーを開く`}
            className="m-1 flex size-10 items-center justify-center rounded-lg text-primary hover:bg-primary-soft focus-visible:outline-3 focus-visible:outline-primary"
            style={{ anchorName }}
          >
            <CalendarIcon />
          </button>
          {/* 入力欄の下に表示し、入りきらなければ上や左にずらす（未対応のブラウザでは中央）。 */}
          <div
            ref={popoverRef}
            id={id}
            popover="auto"
            role="dialog"
            aria-label={`${label}を選ぶ`}
            className="m-auto w-80 max-w-[calc(100vw-1rem)] rounded-xl border border-border bg-surface p-3 shadow-lg supports-[position-area:bottom]:inset-auto supports-[position-area:bottom]:my-1 supports-[position-area:bottom]:[position-area:bottom_span-left] supports-[position-area:bottom]:[position-try-fallbacks:bottom_span-right,top_span-left,top_span-right]"
            style={{ positionAnchor: anchorName }}
            onToggle={({ newState }) => setOpen(newState === "open")}
          >
            {open && (
              <Calendar
                value={isValidDate(value) ? value : ""}
                defaultDate={
                  defaultDate && isValidDate(defaultDate)
                    ? defaultDate
                    : undefined
                }
                onSelect={(date) => {
                  onChange(date);
                  popoverRef.current?.hidePopover();
                }}
              />
            )}
          </div>
        </>
      }
    />
  );
}

function isMouseDevice(): boolean {
  return window.matchMedia("(pointer: fine)").matches;
}

function CalendarIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-6"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4" />
    </svg>
  );
}
