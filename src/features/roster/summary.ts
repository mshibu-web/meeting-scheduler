/** 対象の園児（対象外を除く）と、対象外の園児の人数。 */
export function countChildren(children: readonly { isExcluded: boolean }[]) {
  const excludedCount = children.filter((child) => child.isExcluded).length;
  return { activeCount: children.length - excludedCount, excludedCount };
}
