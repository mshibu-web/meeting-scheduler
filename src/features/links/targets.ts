import type { RosterChild } from "@/features/roster/queries";

type LinkTargetChild = Pick<
  RosterChild,
  "isExcluded" | "linkState" | "hasResponded"
>;

/** 一括発行の対象：対象外でなく、まだURLがない園児。 */
export function getIssueTargets<T extends LinkTargetChild>(children: T[]): T[] {
  return children.filter(
    (child) => !child.isExcluded && child.linkState === "none",
  );
}

/**
 * 一括再発行の対象：対象外でなく、未配布かつ未回答の園児（requirements.md 3.7）。
 * 回答済みの園児は、URLが届いているため除く。
 */
export function getReissueTargets<T extends LinkTargetChild>(
  children: T[],
): T[] {
  return children.filter(
    (child) =>
      !child.isExcluded &&
      child.linkState === "undistributed" &&
      !child.hasResponded,
  );
}

/** 配布の状況（対象外を除く）。 */
export function countLinkStates(children: readonly LinkTargetChild[]) {
  const active = children.filter((child) => !child.isExcluded);
  const count = (state: RosterChild["linkState"]) =>
    active.filter((child) => child.linkState === state).length;
  return {
    distributed: count("distributed"),
    undistributed: count("undistributed"),
    none: count("none"),
  };
}
