import { useState } from "react";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import { listDates } from "@/domain/datetime/jst";
import type { EventSettingsInput } from "../schema";
import { FieldError } from "./field-error";

type Day = EventSettingsInput["days"][number];

type AddDaysFieldsProps = { days: Day[]; onChange: (days: Day[]) => void };

const DEFAULT_TIMES = { startTime: "14:00", endTime: "17:00" };

/** 期間を指定して、面談の実施日をまとめて追加する。 */
export function AddDaysFields({ days, onChange }: AddDaysFieldsProps) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [skipWeekends, setSkipWeekends] = useState(true);
  const [error, setError] = useState<string>();

  function addDays() {
    const existing = new Set(days.map(({ date }) => date));
    const newDates = listDates(from, to, { skipWeekends }).filter(
      (date) => !existing.has(date),
    );
    if (newDates.length === 0) {
      setError("追加できる日がありません。期間を確認してください。");
      return;
    }
    setError(undefined);
    const newDays = newDates.map((date) => ({
      date,
      ...DEFAULT_TIMES,
      breaks: [],
    }));
    onChange(
      [...days, ...newDays].sort((a, b) => a.date.localeCompare(b.date)),
    );
  }

  return (
    <fieldset className="flex min-w-0 flex-col gap-3 rounded-lg bg-primary-soft p-4">
      <legend className="sr-only">実施日をまとめて追加</legend>
      <div className="flex flex-wrap items-end gap-3">
        <TextField
          label="面談期間の初日"
          type="date"
          value={from}
          onChange={({ target }) => setFrom(target.value)}
        />
        <TextField
          label="面談期間の最終日"
          type="date"
          value={to}
          onChange={({ target }) => setTo(target.value)}
        />
        <label className="flex min-h-12 items-center gap-2">
          <input
            type="checkbox"
            className="size-5"
            checked={skipWeekends}
            onChange={({ target }) => setSkipWeekends(target.checked)}
          />
          土日を除く
        </label>
        <Button onClick={addDays}>実施日を追加</Button>
      </div>
      <p className="text-sm text-muted">
        祝日などは、追加した後に「この日は実施しない」で外してください。
      </p>
      <FieldError message={error} />
    </fieldset>
  );
}
