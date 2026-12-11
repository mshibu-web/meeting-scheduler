import { DateField } from "@/components/ui/date-field";
import { TimeSelect } from "@/components/ui/time-select";

type DeadlineFieldProps = {
  /** "2027-01-12T17:00" の形 */
  value: string;
  error?: string;
  onChange: (value: string) => void;
};

/** 回答締切の日付と時刻。 */
export function DeadlineField({ value, error, onChange }: DeadlineFieldProps) {
  const [date = "", time = ""] = value.split("T");
  // 誤りは、直してほしい欄に表示する。
  const isOnlyTimeMissing = date !== "" && time === "";

  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap gap-4">
        <DateField
          label="回答締切の日付"
          required
          value={date}
          error={isOnlyTimeMissing ? undefined : error}
          onChange={(next) => onChange(joinDateTime(next, time))}
        />
        <TimeSelect
          label="回答締切の時刻"
          value={time}
          error={isOnlyTimeMissing ? error : undefined}
          onChange={(next) => onChange(joinDateTime(date, next))}
        />
      </div>
      <p className="text-sm text-muted">最初の面談枠より前にしてください。</p>
    </div>
  );
}

function joinDateTime(date: string, time: string): string {
  return date || time ? `${date}T${time}` : "";
}
