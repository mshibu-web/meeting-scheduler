/** 左側（園児）から右側（枠）への候補。cost が小さいほど望ましい。 */
export type Candidate = { right: number; cost: bigint };

type Path = { lastRight: number; previousLeft: ReadonlyMap<number, number> };

/**
 * 左側の全員を、重複なく右側に割り当てる組み合わせのうち、コストの合計が最小のものを求める。
 * 1人ずつ加え、必要なら決定済みの人を別の候補へ動かす（最小費用の二部マッチング）。
 *
 * @returns 左側の番号順に並べた、割り当て先の右側の番号
 */
export function findMinCostMatching(
  candidatesByLeft: readonly (readonly Candidate[])[],
): number[] {
  const rightByLeft = new Map<number, number>();
  const leftByRight = new Map<number, number>();

  for (let left = 0; left < candidatesByLeft.length; left++) {
    const path = findCheapestPath(
      left,
      candidatesByLeft,
      rightByLeft,
      leftByRight,
    );
    applyPath(left, path, rightByLeft, leftByRight);
  }

  return candidatesByLeft.map((_, left) => rightByLeft.get(left)!);
}

/**
 * start を加えるために必要な移動のうち、コストの増加が最も小さいものを探す。
 * 移動によるコストは減ることもあるため、負の値に対応した方法（ベルマン・フォード法）を使う。
 */
function findCheapestPath(
  start: number,
  candidatesByLeft: readonly (readonly Candidate[])[],
  rightByLeft: ReadonlyMap<number, number>,
  leftByRight: ReadonlyMap<number, number>,
): Path {
  const costToLeft = new Map([[start, BigInt(0)]]);
  const costToRight = new Map<number, bigint>();
  const previousLeft = new Map<number, number>();
  const queue = [start];

  for (let left = queue.shift(); left !== undefined; left = queue.shift()) {
    for (const { right, cost } of candidatesByLeft[left]) {
      if (right === rightByLeft.get(left)) continue;

      const newCost = costToLeft.get(left)! + cost;
      const knownCost = costToRight.get(right);
      if (knownCost !== undefined && knownCost <= newCost) continue;

      costToRight.set(right, newCost);
      previousLeft.set(right, left);

      // 使用中の枠なら、今の人に移ってもらう場合を続けて調べる。
      const owner = leftByRight.get(right);
      if (owner !== undefined) {
        costToLeft.set(owner, newCost - costOf(candidatesByLeft[owner], right));
        if (!queue.includes(owner)) queue.push(owner);
      }
    }
  }

  let lastRight: number | undefined;
  for (const [right, cost] of costToRight) {
    if (leftByRight.has(right)) continue;
    if (lastRight === undefined || cost < costToRight.get(lastRight)!) {
      lastRight = right;
    }
  }
  if (lastRight === undefined) {
    throw new Error("全員を割り当てられる組み合わせがありません。");
  }
  return { lastRight, previousLeft };
}

/** 見つかった移動を、空いている枠から順にさかのぼって反映する。 */
function applyPath(
  start: number,
  { lastRight, previousLeft }: Path,
  rightByLeft: Map<number, number>,
  leftByRight: Map<number, number>,
): void {
  let right = lastRight;
  for (;;) {
    const left = previousLeft.get(right)!;
    const vacatedRight = rightByLeft.get(left);
    rightByLeft.set(left, right);
    leftByRight.set(right, left);
    if (left === start || vacatedRight === undefined) return;
    right = vacatedRight;
  }
}

function costOf(candidates: readonly Candidate[], right: number): bigint {
  return candidates.find((candidate) => candidate.right === right)!.cost;
}
