import { z } from "zod";

/**
 * 実際に選べる希望の上限。希望時間帯が最大の希望数より少ない案件もある
 * （保存の条件は「必須の希望数以上の時間帯」）ため、時間帯の数でも抑える。
 */
export function countSelectableChoices(
  maxChoices: number,
  windowCount: number,
): number {
  return Math.min(maxChoices, windowCount);
}

/**
 * 保護者が送った希望（希望時間帯のID）を確かめる。件数が必須〜最大の範囲で、重複がなく、
 * すべてその案件で選べる時間帯であれば、そのまま返す。それ以外は null。
 * 画面からは送れない値も、改ざんされた送信として拒否する（DB関数でも確かめ直す）。
 */
export function parseWindowIds(
  windowIds: unknown,
  rule: {
    selectableWindowIds: readonly string[];
    requiredChoices: number;
    maxChoices: number;
  },
): string[] | null {
  const selectable = new Set(rule.selectableWindowIds);
  const parsed = z
    .array(z.uuid())
    .min(rule.requiredChoices)
    .max(rule.maxChoices)
    .refine((ids) => new Set(ids).size === ids.length)
    .refine((ids) => ids.every((id) => selectable.has(id)))
    .safeParse(windowIds);
  return parsed.success ? parsed.data : null;
}

/**
 * 希望時間帯を押したときの、新しい選択（第1希望から順の時間帯のID）。
 * - 選んでいない時間帯：最大の希望数に達していなければ、次の希望として後ろに加える。
 * - 選んでいる時間帯：外し、後ろの希望を1つずつ繰り上げる。
 * 最大に達していて加えられない場合は、元の選択をそのまま返す。
 */
export function toggleChoice(
  selected: readonly string[],
  windowId: string,
  maxChoices: number,
): string[] {
  if (selected.includes(windowId)) {
    return selected.filter((id) => id !== windowId);
  }
  if (selected.length >= maxChoices) return [...selected];
  return [...selected, windowId];
}

/** あと何件選ぶと、必須の希望数に届くか（届いていれば 0）。 */
export function countRemainingRequired(
  selectedCount: number,
  requiredChoices: number,
): number {
  return Math.max(requiredChoices - selectedCount, 0);
}
