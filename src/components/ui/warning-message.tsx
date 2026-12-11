import type { ComponentProps } from "react";

type WarningMessageProps = Omit<ComponentProps<"div">, "className">;

/**
 * 確認をうながす注意の表示。エラー（赤）ほど強調せず、通常の案内とは見分けられるよう、
 * 淡いオレンジの背景・オレンジの枠線・濃いオレンジの文字と、注意のアイコンで表示する。
 */
export function WarningMessage({ children, ...props }: WarningMessageProps) {
  return (
    <div
      className="flex items-start gap-2 rounded-lg border-2 border-warning-border bg-warning-soft p-3 text-warning"
      {...props}
    >
      <WarningIcon />
      <div className="min-w-0">
        {/* アイコンは読み上げないため、注意であることを言葉で伝える。 */}
        <span className="sr-only">注意：</span>
        {children}
      </div>
    </div>
  );
}

function WarningIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      // 1行目の文字の高さの中央にそろえる。
      className="mt-0.5 size-5 shrink-0"
    >
      <path d="M12 3.5 2.5 20h19L12 3.5Z" />
      <path d="M12 10v4.5M12 17.5h.01" />
    </svg>
  );
}
