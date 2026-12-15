import { hasReached } from "@/domain/datetime/expiry";

type StartCollectingInput = {
  answerDeadline: Date;
  slotCount: number;
  requiredChoices: number;
  /** 対象外を除いた、登録済みの園児の数 */
  childCount: number;
};

/**
 * 回答の受付を開始できない理由（開始できるなら空）。
 * DB関数 start_collecting と同じ条件で、開始の前に画面で理由を示すために使う
 * （判定の正はDB関数。締切ちょうどは「過ぎた」とする）。
 */
export function getStartBlockers(
  {
    answerDeadline,
    slotCount,
    requiredChoices,
    childCount,
  }: StartCollectingInput,
  now: Date,
): string[] {
  const blockers: string[] = [];
  if (hasReached(answerDeadline, now)) {
    blockers.push("回答締切を過ぎています。回答締切を変更してください。");
  }
  // 保存の時点で「必須回答数 ≤ 希望時間帯の数 ≤ 面談枠の数」を確かめるため、通常は起きない。
  // DB関数 start_collecting と条件をそろえる安全策として残す。
  if (slotCount < requiredChoices) {
    blockers.push(
      `面談枠（${slotCount}枠）が、必須の希望数（${requiredChoices}件）より少なくなっています。実施日や時間帯を追加してください。`,
    );
  }
  if (slotCount < childCount) {
    blockers.push(
      `面談枠（${slotCount}枠）が、名簿の園児（対象外を除く${childCount}人）より少なくなっています。実施日や時間帯を追加するか、辞退などの園児を「対象外」にしてください。`,
    );
  }
  return blockers;
}
