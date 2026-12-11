/** 対象人数の上限（DBの制約と、園児の登録数の上限と同じ値）。 */
export const MAX_CHILDREN = 100;

/**
 * 準備中に必要な面談枠の数。予定人数と、登録済みの園児数の多い方とする。
 * （回答の受付開始時は、DBが登録済みの園児数だけで判定する。）
 */
export function getNeededSlotCount(
  plannedChildCount: number | null,
  childCount: number,
): number {
  return Math.max(plannedChildCount ?? 0, childCount);
}

/** 入力中の予定人数。未入力や誤りなら null を返す。 */
export function parsePlannedChildCount(value: string): number | null {
  const count = Number(value);
  return Number.isInteger(count) && count >= 1 && count <= MAX_CHILDREN
    ? count
    : null;
}
