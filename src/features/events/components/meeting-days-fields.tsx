import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import type { EventSettingsInput } from "../schema";
import type { SettingsErrors } from "../validate-settings";
import { AddDaysFields } from "./add-days-fields";
import { FieldError } from "./field-error";

type Day = EventSettingsInput["days"][number];

type MeetingDaysFieldsProps = {
  days: Day[];
  errors: SettingsErrors;
  onChange: (days: Day[]) => void;
};

/** 面談の実施日の一覧。 */
export function MeetingDaysFields({
  days,
  errors,
  onChange,
}: MeetingDaysFieldsProps) {
  const replaceAt = (index: number, day: Day) =>
    onChange(days.map((current, i) => (i === index ? day : current)));

  function copyTimesToAll({ startTime, endTime, breaks }: Day) {
    onChange(days.map(({ date }) => ({ date, startTime, endTime, breaks })));
  }

  return (
    <>
      <AddDaysFields days={days} onChange={onChange} />
      <FieldError message={errors.days} />
      {days.map((day, index) => (
        <DayFields
          key={index}
          number={index + 1}
          day={day}
          errorOf={(name) => errors[`days.${index}.${name}`]}
          onChange={(changed) => replaceAt(index, changed)}
          onCopy={days.length > 1 ? () => copyTimesToAll(day) : undefined}
          onRemove={() => onChange(days.filter((_, i) => i !== index))}
        />
      ))}
    </>
  );
}

type DayFieldsProps = {
  number: number;
  day: Day;
  errorOf: (name: string) => string | undefined;
  onChange: (day: Day) => void;
  onCopy?: () => void;
  onRemove: () => void;
};

/** 1日分の日付・時間帯・除外時間。 */
function DayFields({
  number,
  day,
  errorOf,
  onChange,
  onCopy,
  onRemove,
}: DayFieldsProps) {
  const changeBreak = (
    index: number,
    changes: Partial<Day["breaks"][number]>,
  ) =>
    onChange({
      ...day,
      breaks: day.breaks.map((range, i) =>
        i === index ? { ...range, ...changes } : range,
      ),
    });

  return (
    <fieldset className="flex min-w-0 flex-col gap-3 rounded-lg border border-border p-4">
      <legend className="px-1 font-bold">実施日{number}</legend>
      <div className="grid gap-3 sm:grid-cols-3">
        <TextField
          label="日付"
          type="date"
          value={day.date}
          error={errorOf("date")}
          onChange={({ target }) => onChange({ ...day, date: target.value })}
        />
        <TimeField
          label="開始"
          value={day.startTime}
          onChange={(startTime) => onChange({ ...day, startTime })}
        />
        <TimeField
          label="終了"
          value={day.endTime}
          onChange={(endTime) => onChange({ ...day, endTime })}
        />
      </div>
      <FieldError message={errorOf("time")} />

      {day.breaks.map((range, index) => (
        <div key={index} className="flex flex-col gap-2">
          <div className="flex flex-wrap items-end gap-3">
            <TimeField
              label={`除外時間${index + 1}の開始`}
              value={range.startTime}
              onChange={(startTime) => changeBreak(index, { startTime })}
            />
            <TimeField
              label={`除外時間${index + 1}の終了`}
              value={range.endTime}
              onChange={(endTime) => changeBreak(index, { endTime })}
            />
            <Button
              variant="secondary"
              aria-label={`除外時間${index + 1}を取り消す`}
              onClick={() =>
                onChange({
                  ...day,
                  breaks: day.breaks.filter((_, i) => i !== index),
                })
              }
            >
              取り消す
            </Button>
          </div>
          <FieldError message={errorOf(`breaks.${index}`)} />
        </div>
      ))}

      <div className="flex flex-wrap gap-3">
        <Button
          variant="secondary"
          onClick={() =>
            onChange({
              ...day,
              breaks: [...day.breaks, { startTime: "", endTime: "" }],
            })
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

type TimeFieldProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
};

function TimeField({ label, value, onChange }: TimeFieldProps) {
  return (
    <TextField
      label={label}
      type="time"
      step={300}
      value={value}
      onChange={({ target }) => onChange(target.value)}
    />
  );
}
