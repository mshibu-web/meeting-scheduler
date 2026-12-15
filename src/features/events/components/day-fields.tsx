import { Button } from "@/components/ui/button";
import { DateField } from "@/components/ui/date-field";
import { StatusLine } from "@/components/ui/status-line";
import { TimeSelect } from "@/components/ui/time-select";
import { fromJst, isValidDate } from "@/domain/datetime/jst";
import { findBreaksOutsideDay, isBlankRange } from "@/domain/slots/settings";
import {
  countSlots,
  countWindows,
  type TimelineItem,
} from "@/domain/slots/timeline";
import { formatDate } from "@/lib/format";
import type { EventSettingsInput } from "../schema";
import { DayTimeline } from "./day-timeline";

export type Day = EventSettingsInput["days"][number];
type BreakRange = Day["breaks"][number];

type DayFieldsProps = {
  number: number;
  day: Day;
  timeline: TimelineItem[] | null;
  feedback: string | null;
  errorOf: (name: string) => string | undefined;
  onChange: (day: Day) => void;
  onCopy?: () => void;
  onRemove: () => void;
};

/** 1日分の日付・時間帯・除外時間と、そこからできる希望時間帯と面談枠。 */
export function DayFields({
  number,
  day,
  timeline,
  feedback,
  errorOf,
  onChange,
  onCopy,
  onRemove,
}: DayFieldsProps) {
  const setBreaks = (breaks: BreakRange[]) => onChange({ ...day, breaks });
  const breaksOutside = findBreaksOutsideDay(day);

  return (
    <fieldset className="flex min-w-0 flex-col gap-4 rounded-lg border border-border p-4">
      <legend className="px-1 text-lg font-bold">
        実施日{number}
        {isValidDate(day.date) && `　${formatDate(fromJst(day.date))}`}
        {timeline && (
          <span className="ml-3 text-primary">
            {countWindows(timeline)}時間帯・{countSlots(timeline)}枠
          </span>
        )}
      </legend>
      <div className="flex flex-col gap-2">
        <StatusLine message={feedback}>
          希望時間帯と、面談枠の開始時刻
        </StatusLine>
        <DayTimeline items={timeline} />
      </div>

      <div className="flex flex-wrap gap-4">
        <DateField
          label="日付"
          value={day.date}
          error={errorOf("date")}
          onChange={(date) => onChange({ ...day, date })}
        />
        <TimeSelect
          label="開始"
          value={day.startTime}
          error={errorOf("startTime")}
          onChange={(startTime) => onChange({ ...day, startTime })}
        />
        <TimeSelect
          label="終了"
          value={day.endTime}
          error={errorOf("endTime")}
          onChange={(endTime) => onChange({ ...day, endTime })}
        />
      </div>

      {day.breaks.map((range, index) => (
        <BreakFields
          key={index}
          number={index + 1}
          range={range}
          isOutsideDay={breaksOutside.includes(index)}
          errorOf={(name) => errorOf(`breaks.${index}.${name}`)}
          onChange={(changed) =>
            setBreaks(day.breaks.map((b, i) => (i === index ? changed : b)))
          }
          onRemove={() => setBreaks(day.breaks.filter((_, i) => i !== index))}
        />
      ))}

      <div className="flex flex-wrap gap-3">
        <Button
          variant="secondary"
          onClick={() =>
            setBreaks([...day.breaks, { startTime: "", endTime: "" }])
          }
        >
          休憩などの除外時間を追加
        </Button>
        {onCopy && (
          <Button variant="secondary" onClick={onCopy}>
            この日の時間を全日にコピー
          </Button>
        )}
        <Button variant="secondary" onClick={onRemove}>
          この日は実施しない
        </Button>
      </div>
    </fieldset>
  );
}

type BreakFieldsProps = {
  number: number;
  range: BreakRange;
  /** 開始〜終了の外に一部でもかかるか */
  isOutsideDay: boolean;
  errorOf: (name: keyof BreakRange) => string | undefined;
  onChange: (range: BreakRange) => void;
  onRemove: () => void;
};

function BreakFields({
  number,
  range,
  isOutsideDay,
  errorOf,
  onChange,
  onRemove,
}: BreakFieldsProps) {
  return (
    <div className="flex flex-col gap-2 rounded-lg border-l-4 border-accent bg-background p-3">
      <div className="flex flex-wrap gap-4">
        <TimeSelect
          label={`除外時間${number}の開始`}
          value={range.startTime}
          error={errorOf("startTime")}
          onChange={(startTime) => onChange({ ...range, startTime })}
        />
        <TimeSelect
          label={`除外時間${number}の終了`}
          value={range.endTime}
          error={errorOf("endTime")}
          onChange={(endTime) => onChange({ ...range, endTime })}
        />
        {/* PCでは、見出しの高さの分だけ下げて、入力欄とそろえる。 */}
        <div className="sm:pt-7">
          <Button
            variant="secondary"
            aria-label={`除外時間${number}を取り消す`}
            onClick={onRemove}
          >
            取り消す
          </Button>
        </div>
      </div>
      {isOutsideDay && (
        <p className="text-sm font-bold">
          <span aria-hidden="true">⚠ </span>
          {`除外時間${number}が、開始〜終了の外にかかっています。外の部分は面談枠に影響しません。不要なら取り消してください。`}
        </p>
      )}
      {isBlankRange(range) && (
        <p className="text-sm text-muted">
          未入力（このままなら保存されません）
        </p>
      )}
    </div>
  );
}
