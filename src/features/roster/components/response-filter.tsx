import type { ResponseFilter } from "../summary";

const OPTIONS: { value: ResponseFilter; label: string }[] = [
  { value: "all", label: "すべて" },
  { value: "answered", label: "回答済み" },
  { value: "unanswered", label: "未回答" },
];

/** 名簿を回答の状況で絞り込む（すべて／回答済み／未回答）。 */
export function ResponseFilterControl({
  value,
  onChange,
}: {
  value: ResponseFilter;
  onChange: (value: ResponseFilter) => void;
}) {
  return (
    <fieldset className="flex flex-wrap items-center gap-2">
      <legend className="sr-only">回答の状況で絞り込む</legend>
      {OPTIONS.map((option) => (
        <label
          key={option.value}
          className="flex min-h-10 cursor-pointer items-center rounded-full border border-border bg-surface px-4 text-sm font-bold has-checked:border-primary has-checked:bg-primary-soft has-checked:text-primary has-focus-visible:outline-3 has-focus-visible:outline-primary"
        >
          <input
            type="radio"
            name="response-filter"
            value={option.value}
            checked={value === option.value}
            onChange={() => onChange(option.value)}
            className="sr-only"
          />
          {value === option.value && <span aria-hidden="true">✓ </span>}
          {option.label}
        </label>
      ))}
    </fieldset>
  );
}
