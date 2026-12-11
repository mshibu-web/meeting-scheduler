import type { ReactNode } from "react";
import type { LinkState, RosterChild } from "../queries";

const LINK_LABELS: Record<LinkState, { icon: string; label: string }> = {
  none: { icon: "−", label: "URL未発行" },
  undistributed: { icon: "●", label: "未配布" },
  distributed: { icon: "✓", label: "配布済み" },
};

/** 園児の状態（対象外・URLの配布・回答）を、文字とアイコンで表示する。 */
export function ChildStatus({ child }: { child: RosterChild }) {
  const link = LINK_LABELS[child.linkState];
  return (
    <ul className="flex flex-wrap gap-2 text-sm font-bold" aria-label="状態">
      {child.isExcluded ? (
        <Badge className="border-border bg-surface text-muted">対象外</Badge>
      ) : (
        <Badge
          className={
            child.linkState === "distributed"
              ? "border-primary bg-surface text-foreground"
              : "border-border bg-surface text-muted"
          }
        >
          <span aria-hidden="true">{link.icon} </span>
          {link.label}
        </Badge>
      )}
      {child.hasResponded && (
        <Badge className="border-success bg-success-soft text-success">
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
    <li className={`rounded-full border px-3 py-1 ${className}`}>{children}</li>
  );
}
