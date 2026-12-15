import { useId } from "react";
import { FieldError } from "@/components/ui/field-error";
import {
  DEFAULT_WINDOW_MINUTES,
  WINDOW_MINUTES_OPTIONS,
} from "@/domain/slots/settings";

type WindowMinutesFieldProps = {
  value: string;
  error?: string;
  onChange: (value: string) => void;
};

/** 保護者が希望を選ぶ時間帯の単位（60分・30分）。 */
export function WindowMinutesField({
  value,
  error,
  onChange,
}: WindowMinutesFieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;

  return (
    <fieldset
      aria-describedby={[hintId, error && errorId].filter(Boolean).join(" ")}
      aria-invalid={error ? true : undefined}
      className="flex min-w-0 flex-col gap-2"
    >
      <legend className="font-bold">保護者が希望を選ぶ時間帯の単位</legend>
      <p id={hintId} className="text-sm text-muted">
        保護者は「14:00〜15:00」のような時間帯で希望を選びます。面談は、選ばれた時間帯の中に収まるように決まります。面談時間より短くはできません。
      </p>
      <div className="flex flex-wrap gap-2">
        {WINDOW_MINUTES_OPTIONS.map((minutes) => {
          const checked = value === String(minutes);
          return (
            <label
              key={minutes}
              className="flex min-h-11 cursor-pointer items-center rounded-full border border-border bg-surface px-4 font-bold has-checked:border-primary has-checked:bg-primary-soft has-checked:text-primary has-focus-visible:outline-3 has-focus-visible:outline-primary"
            >
              <input
                type="radio"
                name={`${id}-window-minutes`}
                value={minutes}
                checked={checked}
                onChange={() => onChange(String(minutes))}
                className="sr-only"
              />
              {checked && <span aria-hidden="true">✓ </span>}
              {minutes}分ごと
              {minutes === DEFAULT_WINDOW_MINUTES && "（標準）"}
            </label>
          );
        })}
      </div>
      <FieldError id={errorId} message={error} />
    </fieldset>
  );
}
