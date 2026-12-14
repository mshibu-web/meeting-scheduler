/** 対象の園児（対象外を除く）と、対象外の園児の人数。 */
export function countChildren(children: readonly { isExcluded: boolean }[]) {
  const excludedCount = children.filter((child) => child.isExcluded).length;
  return { activeCount: children.length - excludedCount, excludedCount };
}

type ResponseChild = { isExcluded: boolean; hasResponded: boolean };

/**
 * 回答の状況（対象外を除く）。回答率は小数点以下を切り捨てた百分率で、
 * 全員が回答するまで 100% と表示しないようにする。対象がいなければ null。
 */
export function countResponses(children: readonly ResponseChild[]) {
  const active = children.filter((child) => !child.isExcluded);
  const answered = active.filter((child) => child.hasResponded).length;
  return {
    answered,
    unanswered: active.length - answered,
    rate:
      active.length === 0 ? null : Math.floor((answered / active.length) * 100),
  };
}

/** 名簿の絞り込み（回答）。対象外の園児は「すべて」のときだけ表示する。 */
export type ResponseFilter = "all" | "answered" | "unanswered";

export function matchesResponseFilter(
  child: ResponseChild,
  filter: ResponseFilter,
): boolean {
  if (filter === "all") return true;
  if (child.isExcluded) return false;
  return filter === "answered" ? child.hasResponded : !child.hasResponded;
}
