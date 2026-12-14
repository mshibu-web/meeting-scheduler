import { z } from "zod";

/**
 * 実際に選べる希望の上限。面談枠が最大の希望数より少ない案件もある
 * （受付開始の条件は「必須の希望数・園児の数以上の枠」）ため、枠の数でも抑える。
 */
export function countSelectableChoices(
  maxChoices: number,
  slotCount: number,
): number {
  return Math.min(maxChoices, slotCount);
}

/**
 * 保護者が送った希望（枠のID）を確かめる。件数が必須〜最大の範囲で、重複がなく、
 * すべてその案件で選べる枠であれば、そのまま返す。それ以外は null。
 * 画面からは送れない値も、改ざんされた送信として拒否する（DB関数でも確かめ直す）。
 */
export function parseSlotIds(
  slotIds: unknown,
  rule: {
    selectableSlotIds: readonly string[];
    requiredChoices: number;
    maxChoices: number;
  },
): string[] | null {
  const selectable = new Set(rule.selectableSlotIds);
  const parsed = z
    .array(z.uuid())
    .min(rule.requiredChoices)
    .max(rule.maxChoices)
    .refine((ids) => new Set(ids).size === ids.length)
    .refine((ids) => ids.every((id) => selectable.has(id)))
    .safeParse(slotIds);
  return parsed.success ? parsed.data : null;
}

/**
 * 面談枠を押したときの、新しい選択（第1希望から順の枠のID）。
 * - 選んでいない枠：最大の希望数に達していなければ、次の希望として後ろに加える。
 * - 選んでいる枠：外し、後ろの希望を1つずつ繰り上げる。
 * 最大に達していて加えられない場合は、元の選択をそのまま返す。
 */
export function toggleChoice(
  selected: readonly string[],
  slotId: string,
  maxChoices: number,
): string[] {
  if (selected.includes(slotId)) {
    return selected.filter((id) => id !== slotId);
  }
  if (selected.length >= maxChoices) return [...selected];
  return [...selected, slotId];
}

/** あと何件選ぶと、必須の希望数に届くか（届いていれば 0）。 */
export function countRemainingRequired(
  selectedCount: number,
  requiredChoices: number,
): number {
  return Math.max(requiredChoices - selectedCount, 0);
}
