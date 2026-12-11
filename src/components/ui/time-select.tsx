import { useId, type ReactNode } from "react";
import { FieldError } from "./field-error";

const HOURS = Array.from({ length: 24 }, (_, i) => twoDigits(i));
const MINUTES = Array.from({ length: 12 }, (_, i) => twoDigits(i * 5));

type TimeSelectProps = {
  label: string;
  /** "14:00" の形。未入力は空文字。 */
  value: string;
  error?: string;
  onChange: (value: string) => void;
};

/** 時刻の入力欄。「時」と「分」（5分刻み）を選ぶ。 */
export function TimeSelect({ label, value, error, onChange }: TimeSelectProps) {
  const id = useId();
  const labelId = `${id}-label`;
  const errorId = `${id}-error`;
  const [hour = "", minute = ""] = value.split(":");
  const errorProps = {
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? errorId : undefined,
  };

  return (
    <div className="flex flex-col gap-1">
      <span id={labelId} className="font-bold">
        {label}
      </span>
      <div
        role="group"
        aria-labelledby={labelId}
        className="flex flex-wrap items-center gap-1"
      >
        <Select
          aria-label={`${label}の時`}
          value={hour}
          options={HOURS}
          {...errorProps}
          // 分を選び忘れないよう、先に「時」を選ぶと「00分」にする。
          onChange={(next) => onChange(next && `${next}:${minute || "00"}`)}
        >
          <option value="">--</option>
        </Select>
        <span aria-hidden="true">時</span>
        <Select
          aria-label={`${label}の分`}
          value={minute}
          options={MINUTES}
          disabled={hour === ""}
          {...errorProps}
          onChange={(next) => onChange(`${hour}:${next}`)}
        >
          {hour === "" && <option value="">--</option>}
        </Select>
        <span aria-hidden="true">分</span>
      </div>
      <FieldError id={errorId} message={error} />
    </div>
  );
}

type SelectProps = {
  "aria-label": string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
  value: string;
  options: string[];
  disabled?: boolean;
  onChange: (value: string) => void;
  children?: ReactNode;
};

function Select({ options, onChange, children, ...props }: SelectProps) {
  return (
    <select
      className="min-h-12 rounded-lg border border-border bg-surface px-2 focus-visible:outline-3 focus-visible:outline-primary disabled:opacity-60 aria-invalid:border-2 aria-invalid:border-danger"
      onChange={({ target }) => onChange(target.value)}
      {...props}
    >
      {children}
      {options.map((option) => (
        <option key={option} value={option}>
          {option}
        </option>
      ))}
    </select>
  );
}

function twoDigits(value: number): string {
  return String(value).padStart(2, "0");
}
