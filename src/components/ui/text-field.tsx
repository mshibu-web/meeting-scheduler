import { useId, type ComponentProps, type ReactNode } from "react";
import { FieldError } from "./field-error";

type TextFieldProps = Omit<
  ComponentProps<"input">,
  "id" | "className" | "aria-invalid" | "aria-describedby"
> & {
  label: string;
  hint?: string;
  error?: string;
  /** 入力欄の右端に重ねる部品。マウスで操作する端末でだけ表示する。 */
  trailing?: ReactNode;
};

export function TextField({
  label,
  hint,
  error,
  trailing,
  ...props
}: TextFieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint && hintId, error && errorId]
    .filter(Boolean)
    .join(" ");

  // 4つの行（項目名・説明・入力欄・エラー）。FieldRow の中では、隣の欄と行の高さがそろう。
  return (
    <div className="row-span-4 grid min-w-0 grid-cols-1 grid-rows-subgrid content-start">
      <label htmlFor={id} className="row-start-1 font-bold">
        {label}
      </label>
      {hint && (
        <p id={hintId} className="row-start-2 mt-1 text-sm text-muted">
          {hint}
        </p>
      )}
      <div className="relative row-start-3 mt-1 grid grid-cols-1">
        <input
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          className={`min-h-12 min-w-0 rounded-lg border border-border bg-surface px-3 focus-visible:outline-3 focus-visible:outline-primary aria-invalid:border-2 aria-invalid:border-danger ${trailing ? "pointer-fine:pr-13 pointer-fine:[&::-webkit-calendar-picker-indicator]:hidden" : ""}`}
          {...props}
        />
        {trailing && (
          <div className="absolute inset-y-0 right-0 hidden pointer-fine:block">
            {trailing}
          </div>
        )}
      </div>
      <div className="row-start-4">
        <FieldError id={errorId} message={error} />
      </div>
    </div>
  );
}
