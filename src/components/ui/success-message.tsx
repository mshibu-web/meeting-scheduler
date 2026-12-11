import type { ComponentProps } from "react";

type SuccessMessageProps = ComponentProps<"p">;

/**
 * 操作が完了したことを伝える、チェックアイコン付きのメッセージ。
 * 面談枠などのブルーと見分けられるよう、緑で表示する。
 * アイコンは文字と同じ高さにして、表示しても行の高さを変えない。
 */
export function SuccessMessage({
  className = "",
  children,
  ...props
}: SuccessMessageProps) {
  return (
    <p
      className={`rounded-md bg-success-soft font-bold text-success ${className}`}
      {...props}
    >
      <CheckIcon />
      {children}
    </p>
  );
}

function CheckIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={3}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="mr-1 inline-block size-[1em] align-[-0.125em]"
    >
      <path d="M4 12.5l5 5L20 6.5" />
    </svg>
  );
}
