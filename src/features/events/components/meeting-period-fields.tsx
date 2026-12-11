import type { Ref } from "react";
import { Button } from "@/components/ui/button";
import { DateField } from "@/components/ui/date-field";
import { FieldError } from "@/components/ui/field-error";
import { TimeSelect } from "@/components/ui/time-select";
import type { Day } from "./day-fields";
import { ExcludedDays } from "./excluded-days";
import { MeetingPeriod } from "./meeting-period";
import { ReflectPeriodDialog } from "./reflect-period-dialog";
import type { MeetingPeriodState } from "./use-meeting-period";

type MeetingPeriodFieldsProps = {
  state: MeetingPeriodState;
  days: Day[];
  feedback: string | null;
  ref: Ref<HTMLFieldSetElement>;
};

/** 面談期間と時間帯を指定して、実施日をまとめて作る・時刻をそろえる。 */
export function MeetingPeriodFields({
  state,
  days,
  feedback,
  ref,
}: MeetingPeriodFieldsProps) {
  const { period, changePeriod, errorOf, yearsWithoutHolidays } = state;

  return (
    <fieldset
      ref={ref}
      tabIndex={-1}
      className="flex min-w-0 flex-col gap-3 rounded-lg bg-primary-soft p-4 focus-visible:outline-3 focus-visible:outline-primary"
    >
      <legend className="sr-only">面談期間と時間帯</legend>
      {/*
        誤りは直してほしい欄の下に出すため上でそろえ、ボタンなどは見出しの高さの分だけ下げる。
        欄の幅を固定して誤りの文はその中で折り返し、表示しても隣の部品が動かないようにする。
      */}
      <div className="flex flex-wrap items-start gap-3">
        <div className="w-48">
          <DateField
            label="面談期間の初日"
            value={period.from}
            error={errorOf("from")}
            onChange={(from) => changePeriod({ from })}
          />
        </div>
        <div className="w-48">
          <DateField
            label="面談期間の最終日"
            value={period.to}
            error={errorOf("to")}
            defaultDate={period.from}
            onChange={(to) => changePeriod({ to })}
          />
        </div>
        <div className="flex flex-wrap gap-x-4 sm:mt-7">
          <Checkbox
            label="土日を除く"
            checked={period.skipWeekends}
            onChange={(skipWeekends) => changePeriod({ skipWeekends })}
          />
          <Checkbox
            label="祝日を除く"
            checked={period.skipHolidays}
            onChange={(skipHolidays) => changePeriod({ skipHolidays })}
          />
        </div>
      </div>
      <div className="flex flex-wrap items-start gap-3">
        <div className="w-44">
          <TimeSelect
            label="開始時刻"
            value={period.startTime}
            error={errorOf("startTime")}
            onChange={(startTime) => changePeriod({ startTime })}
          />
        </div>
        <div className="w-44">
          <TimeSelect
            label="終了時刻"
            value={period.endTime}
            error={errorOf("endTime")}
            onChange={(endTime) => changePeriod({ endTime })}
          />
        </div>
        <div className="sm:pt-7">
          <ReflectPeriodDialog state={state} />
        </div>
      </div>
      <FieldError message={state.generalError} />
      {yearsWithoutHolidays.length > 0 && (
        <p className="text-sm font-bold">
          <span aria-hidden="true">⚠ </span>
          {`${yearsWithoutHolidays.map((year) => `${year}年`).join("・")}の祝日データがないため、この年の祝日は除かれません。必要な日は、反映した後に「この日は実施しない」で外してください。`}
        </p>
      )}
      {state.isUnreflected && (
        <div className="flex flex-col items-start gap-3 rounded-lg border-2 border-danger bg-surface p-4">
          <p role="status" className="font-bold">
            <span aria-hidden="true">⚠ </span>
            変更した面談期間・時間帯は、まだ反映されていません。「実施日を反映」を押してください。
          </p>
          <Button variant="secondary" onClick={state.undoPeriod}>
            期間・時間帯の変更を取り消す
          </Button>
        </div>
      )}
      <MeetingPeriod dates={days.map(({ date }) => date)} feedback={feedback} />
      <ExcludedDays days={state.excludedDays} onRestore={state.restore} />
    </fieldset>
  );
}

type CheckboxProps = {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
};

function Checkbox({ label, checked, onChange }: CheckboxProps) {
  return (
    <label className="flex min-h-12 items-center gap-2">
      <input
        type="checkbox"
        className="size-5"
        checked={checked}
        onChange={({ target }) => onChange(target.checked)}
      />
      {label}
    </label>
  );
}
