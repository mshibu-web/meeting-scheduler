import type { ReactNode } from "react";
import type { RosterChild } from "../queries";

/**
 * 園児名の横に出す状態（対象外・回答済み）。文字で示す。
 * URLの状態（未発行・未配布・配布済み）は、表の「配布済み」の列で示す。
 */
export function ChildStatus({ child }: { child: RosterChild }) {
  if (!child.isExcluded && !child.hasResponded) return null;
  return (
    <ul className="flex gap-2 text-xs font-bold" aria-label="状態">
      {child.isExcluded && (
        <Badge className="border-border bg-surface text-muted">対象外</Badge>
      )}
      {child.hasResponded && (
        <Badge className="border-success bg-success-soft text-success">
          <span aria-hidden="true">✓ </span>
          回答済み
        </Badge>
      )}
    </ul>
  );
}

function Badge({
  className,
  children,
}: {
  className: string;
  children: ReactNode;
}) {
  return (
    <li
      className={`rounded-full border px-2 py-0.5 whitespace-nowrap ${className}`}
    >
      {children}
    </li>
  );
}
