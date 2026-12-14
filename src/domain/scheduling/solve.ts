import { sortByLottery } from "./lottery";
import { findMinCostMatching, type Candidate } from "./matching";

/** 結果が変わる改修をしたら増やす。過去の結果を、どの計算方法で出したか分かるようにする。 */
export const ALGORITHM_VERSION = 2;
// 版の記録：1＝人数 → 希望順位の合計 → 抽選。2＝希望順位の合計と抽選の間に「回答した希望の件数」を加えた。

/** 回答済みで対象外ではない園児の希望。slotIds は第1希望から順に並べる。 */
export type ChildPreference = { childId: string; slotIds: readonly string[] };

export type Assignment = {
  childId: string;
  slotId: string;
  /** 何番目の希望か（第1希望＝1） */
  choiceRank: number;
};

export type ScheduleResult = {
  assignments: Assignment[];
  /** 希望の範囲内では割り当てられなかった園児（要個別調整） */
  unassignedChildIds: string[];
  /** 割り当てられた希望順位の合計 */
  rankTotal: number;
};

/**
 * 面談日程を自動調整する（requirements.md 3.9）。
 * 同じ希望とシードからは、並び順にかかわらず必ず同じ結果になる。
 */
export function solveSchedule(
  preferences: readonly ChildPreference[],
  seed: string,
): ScheduleResult {
  assertValidInput(preferences, seed);

  const children = sortByLottery(preferences, seed);
  const slotIds = [...new Set(children.flatMap((child) => child.slotIds))];
  const matching = findMinCostMatching(buildCandidates(children, slotIds));

  const assignments: Assignment[] = [];
  const unassignedChildIds: string[] = [];
  children.forEach(({ childId, slotIds: choices }, index) => {
    const slotId = slotIds.at(matching[index]);
    if (slotId === undefined) {
      unassignedChildIds.push(childId);
    } else {
      const choiceRank = choices.indexOf(slotId) + 1;
      assignments.push({ childId, slotId, choiceRank });
    }
  });

  return {
    // くじの順番が画面などに出ないよう、IDの順に並べて返す。
    assignments: assignments.sort((a, b) => (a.childId < b.childId ? -1 : 1)),
    unassignedChildIds: unassignedChildIds.sort(),
    rankTotal: assignments.reduce((sum, { choiceRank }) => sum + choiceRank, 0),
  };
}

/**
 * 調整ルールの優先順位を、1つの数（コスト）に置き換える。
 *
 *   コスト ＝ 未割り当ての人数 × 特大 ＋ 希望順位の合計 × 大
 *          ＋ 割り当てなしの園児が回答した希望の件数 × 中 ＋ くじの順番による差
 *
 * 上位の1は、下位をすべて足した数より必ず大きい。このためコストの合計を最小にすれば、
 * 「人数 → 希望順位の合計 → 回答した希望の件数 → くじ」の順に優先される。
 * 回答件数は、人数と希望順位の合計が同じ組み合わせの中でだけ効き、多く回答した園児が入る方を選ぶ
 * （割り当てなしになる園児の件数の合計を小さくする＝割り当てた園児の件数の合計を大きくする）。
 * 通常の数値では桁が足りないため bigint を使う。
 */
function buildCandidates(
  children: readonly ChildPreference[],
  slotIds: readonly string[],
): Candidate[][] {
  const slotIndexes = new Map(slotIds.map((slotId, index) => [slotId, index]));
  const maxChoices = Math.max(0, ...children.map((c) => c.slotIds.length));

  // くじの差は「1人1桁」の数で表す。くじが先の人ほど上の桁になる。
  const base = BigInt(maxChoices + 1);
  // 各段階の合計は、どれも「人数 × 最大の希望件数」を超えない。
  const levelSize = BigInt(children.length * maxChoices + 1);
  const choiceCountUnit = base ** BigInt(children.length);
  const rankUnit = choiceCountUnit * levelSize;
  const unassignedUnit = rankUnit * levelSize;

  return children.map((child, childIndex) => {
    const digitUnit = base ** BigInt(children.length - 1 - childIndex);
    const choices = child.slotIds.map((slotId, choiceIndex) => ({
      right: slotIndexes.get(slotId)!,
      cost:
        rankUnit * BigInt(choiceIndex + 1) + digitUnit * BigInt(choiceIndex),
    }));
    // 「割り当てなし」は、1人に1つずつ用意した架空の枠として扱う。
    const unassigned = {
      right: slotIds.length + childIndex,
      cost:
        unassignedUnit +
        choiceCountUnit * BigInt(child.slotIds.length) +
        digitUnit * BigInt(maxChoices),
    };
    return [...choices, unassigned];
  });
}

function assertValidInput(
  preferences: readonly ChildPreference[],
  seed: string,
): void {
  if (seed === "") throw new Error("抽選シードがありません。");
  if (hasDuplicate(preferences.map(({ childId }) => childId))) {
    throw new Error("同じ園児が重複しています。");
  }
  if (preferences.some(({ slotIds }) => hasDuplicate(slotIds))) {
    throw new Error("同じ枠を複数の希望に選んでいる園児がいます。");
  }
}

function hasDuplicate(values: readonly string[]): boolean {
  return new Set(values).size !== values.length;
}
