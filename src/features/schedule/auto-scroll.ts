/**
 * ドラッグ中の自動スクロールの速さ（UIから独立した計算）。
 * 画面の上端・下端から EDGE_PX 以内にマウスがあれば、端に近いほど速くスクロールする。
 */

/** 自動スクロールを始める、画面の端からの距離 */
export const EDGE_PX = 80;
/** 1フレーム（約60分の1秒）あたりのスクロール量。端の内側の入り口では最小、端では最大 */
export const MIN_SPEED_PX = 2;
export const MAX_SPEED_PX = 20;

/**
 * マウスの縦の位置（画面の上端からの距離）から、1フレームあたりのスクロール量を求める。
 * 上へは負の値、下へは正の値。端から離れていれば 0。画面の外（負の値や高さ以上）は端として扱う。
 */
export function getAutoScrollSpeed(
  pointerY: number,
  viewportHeight: number,
): number {
  const fromTop = Math.max(0, pointerY);
  const fromBottom = Math.max(0, viewportHeight - pointerY);
  if (fromTop < EDGE_PX && fromTop <= fromBottom) return -speedAt(fromTop);
  if (fromBottom < EDGE_PX) return speedAt(fromBottom);
  return 0;
}

/** 端からの距離が近いほど速くする（距離0で最大、EDGE_PX で最小）。 */
function speedAt(distance: number): number {
  const closeness = 1 - distance / EDGE_PX;
  return Math.round(MIN_SPEED_PX + (MAX_SPEED_PX - MIN_SPEED_PX) * closeness);
}
