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

/**
 * 面談枠の不足を知らせるために必要な枠の数（知らせる必要がない状態なら null）。
 * - 準備中：予定人数と登録済みの園児数の多い方（設定を直せるため、配布の前に気づけるようにする）
 * - 回答受付中・日程調整中：登録済みの園児数（受付開始後も園児を追加できるため、D3）
 */
export function getSlotDemand(
  status: string,
  plannedChildCount: number | null,
  childCount: number,
): { neededCount: number; isStarted: boolean } | null {
  if (status === "preparing") {
    return {
      neededCount: getNeededSlotCount(plannedChildCount, childCount),
      isStarted: false,
    };
  }
  if (status === "collecting" || status === "adjusting") {
    return { neededCount: childCount, isStarted: true };
  }
  return null;
}
