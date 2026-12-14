import type { ChildPreference } from "@/domain/scheduling/solve";

// 日程調整の画面で使う計算（UI・DBから独立した純粋な関数）。

export type ScheduleSlot = { id: string; startsAt: Date; endsAt: Date };

export type ScheduleAssignment = {
  slotId: string;
  /** 自動調整か、手動の変更か */
  source: "auto" | "manual";
  /** 何番目の希望か。希望外（保護者と合意した手動の割り当て）は null */
  choiceRank: number | null;
};

/** 対象の園児（対象外は含めない）。 */
export type ScheduleChild = {
  id: string;
  name: string;
  hasResponded: boolean;
  /** 希望した枠のID（第1希望から順。未回答なら空） */
  choiceSlotIds: string[];
  assignment: ScheduleAssignment | null;
};

/**
 * 要個別調整の理由（今の割り当てから求めるため、手動の変更の後も最新になる）。
 * - unanswered：未回答
 * - all_taken：希望した枠が、すべてほかの園児に割り当て済み
 * - has_empty：希望した枠に空きがある（手動の変更で空いた場合など。そのまま割り当てられる）
 */
export type AttentionReason =
  | { kind: "unanswered" }
  | { kind: "all_taken"; choiceCount: number }
  | { kind: "has_empty"; emptyCount: number };

/** 割り当てがない園児の、要個別調整の理由。割り当てがあれば null。 */
export function getAttentionReason(
  child: ScheduleChild,
  children: readonly ScheduleChild[],
): AttentionReason | null {
  if (child.assignment) return null;
  if (!child.hasResponded || child.choiceSlotIds.length === 0) {
    return { kind: "unanswered" };
  }
  const taken = new Set(children.flatMap((c) => c.assignment?.slotId ?? []));
  const emptyCount = child.choiceSlotIds.filter((id) => !taken.has(id)).length;
  return emptyCount > 0
    ? { kind: "has_empty", emptyCount }
    : { kind: "all_taken", choiceCount: child.choiceSlotIds.length };
}

export function formatAttentionReason(reason: AttentionReason): string {
  switch (reason.kind) {
    case "unanswered":
      return "未回答";
    case "all_taken":
      return reason.choiceCount === 1
        ? "希望した1枠は、ほかの園児に割り当て済み"
        : `希望した${reason.choiceCount}枠は、すべてほかの園児に割り当て済み`;
    case "has_empty":
      return `希望した日時に空きがあります（${reason.emptyCount}枠）`;
  }
}

/** 希望した枠の今の状況：その枠に入っている園児（本人を含む）か、空き（null）。 */
export type ChoiceStatus = {
  rank: number;
  slotId: string;
  occupant: { id: string; name: string; choiceRank: number | null } | null;
};

/** 回答の内容（第1希望から順）と、それぞれの枠に今だれが入っているか。 */
export function describeChoices(
  child: ScheduleChild,
  children: readonly ScheduleChild[],
): ChoiceStatus[] {
  const occupantBySlot = new Map(
    children.flatMap((c) => (c.assignment ? [[c.assignment.slotId, c]] : [])),
  );
  return child.choiceSlotIds.map((slotId, index) => {
    const occupant = occupantBySlot.get(slotId);
    return {
      rank: index + 1,
      slotId,
      occupant: occupant
        ? {
            id: occupant.id,
            name: occupant.name,
            choiceRank: occupant.assignment!.choiceRank,
          }
        : null,
    };
  });
}

/**
 * ドラッグした園児を枠に落としたときに起きること（表示用。実際の変更は planMove で求める）。
 * - move：空き枠へ移る
 * - swap：割り当て済みの園児どうしで入れ替える
 * - displace：要個別調整の園児が入り、元の園児が要個別調整になる
 * 今の枠に落とした場合は、何も変わらないため null。
 */
export type DropKind = "move" | "swap" | "displace";

export function getDropKind(
  dragging: ScheduleChild,
  slotId: string,
  occupant: ScheduleChild | undefined,
): DropKind | null {
  if (dragging.assignment?.slotId === slotId) return null;
  if (!occupant) return "move";
  return dragging.assignment ? "swap" : "displace";
}

/** 調整の状況（まとめに表示する数）。 */
export function summarizeSchedule(
  children: readonly ScheduleChild[],
  slots: readonly ScheduleSlot[],
) {
  const assigned = children.filter((child) => child.assignment);
  return {
    /** 対象の園児（対象外を除く）の数 */
    targetCount: children.length,
    assignedCount: assigned.length,
    attentionCount: children.length - assigned.length,
    emptySlotCount: slots.length - assigned.length,
    /** 調整済みの割合（切り捨て。全員の日時が決まるまで 100% にしない）。対象がいなければ null */
    progressRate:
      children.length === 0
        ? null
        : Math.floor((assigned.length / children.length) * 100),
    /** 手動で変えた割り当ての数（自動調整をやり直すと置き換わる） */
    manualCount: assigned.filter((c) => c.assignment?.source === "manual")
      .length,
    offPreferenceCount: assigned.filter(
      (c) => c.assignment?.choiceRank === null,
    ).length,
    isConsistent: isConsistent(children, slots),
  };
}

/**
 * 表示する内容に食い違いがないか：同じ園児が2回出ない、1つの枠に2人いない、
 * 割り当て先がこの案件の枠である。DBの一意制約で防いでいるが、表示の前にも確かめ、
 * 食い違いがあれば確定させない。
 */
function isConsistent(
  children: readonly ScheduleChild[],
  slots: readonly ScheduleSlot[],
): boolean {
  const slotIds = new Set(slots.map((slot) => slot.id));
  const assignedSlotIds = children.flatMap((c) => c.assignment?.slotId ?? []);
  return (
    new Set(children.map((c) => c.id)).size === children.length &&
    new Set(assignedSlotIds).size === assignedSlotIds.length &&
    assignedSlotIds.every((id) => slotIds.has(id))
  );
}

/** 割り当ての希望順位の表示。例：第2希望／希望外 */
export function formatRank(choiceRank: number | null): string {
  return choiceRank === null ? "希望外" : `第${choiceRank}希望`;
}

/** 自動調整に渡す希望（回答済みの園児だけ。未回答の園児は自動で割り当てない）。 */
export function toPreferences(
  children: readonly ScheduleChild[],
): ChildPreference[] {
  return children
    .filter((child) => child.hasResponded && child.choiceSlotIds.length > 0)
    .map((child) => ({ childId: child.id, slotIds: child.choiceSlotIds }));
}

/** 手動の変更で、1人の園児が移る先（null は割り当てなし＝要個別調整）。 */
export type ChildMove = {
  childId: string;
  name: string;
  fromSlotId: string | null;
  toSlotId: string | null;
  /** 移る前・後の希望順位（希望外・割り当てなしは null） */
  fromRank: number | null;
  toRank: number | null;
  /** 移った先が希望外か（保護者との合意の確認が必要） */
  isOffPreference: boolean;
};

/**
 * 園児を別の枠へ移す（または割り当てを外す）ときの、変わる内容。
 * 移る先に別の園児がいれば入れ替え、その園児は元の枠へ移る（元の枠がなければ要個別調整になる）。
 * 移る園児・入れ替える園児のどちらでも、希望外になる場合は保護者との合意の確認が必要。
 */
export function planMove(
  children: readonly ScheduleChild[],
  childId: string,
  toSlotId: string | null,
): ChildMove[] | null {
  const child = children.find((c) => c.id === childId);
  if (!child) return null;
  const fromSlotId = child.assignment?.slotId ?? null;
  if (fromSlotId === toSlotId) return null;

  const moves = [toMove(child, toSlotId)];
  const occupant =
    toSlotId === null
      ? undefined
      : children.find((c) => c.assignment?.slotId === toSlotId);
  if (occupant) moves.push(toMove(occupant, fromSlotId));
  return moves;
}

function toMove(child: ScheduleChild, toSlotId: string | null): ChildMove {
  const toRank = rankOf(child, toSlotId);
  return {
    childId: child.id,
    name: child.name,
    fromSlotId: child.assignment?.slotId ?? null,
    toSlotId,
    fromRank: child.assignment?.choiceRank ?? null,
    toRank,
    isOffPreference: toSlotId !== null && toRank === null,
  };
}

/** その枠が何番目の希望か（希望していなければ null）。 */
function rankOf(child: ScheduleChild, slotId: string | null): number | null {
  if (slotId === null) return null;
  const index = child.choiceSlotIds.indexOf(slotId);
  return index === -1 ? null : index + 1;
}

/** 移る先の候補：その園児の希望の枠（希望順）と、それ以外の枠（時刻順）。今の枠は除く。 */
export function listMoveTargets(
  child: ScheduleChild,
  slots: readonly ScheduleSlot[],
): { preferred: ScheduleSlot[]; others: ScheduleSlot[] } {
  const current = child.assignment?.slotId;
  const byId = new Map(slots.map((slot) => [slot.id, slot]));
  const preferred = child.choiceSlotIds
    .filter((id) => id !== current)
    .flatMap((id) => byId.get(id) ?? []);
  const preferredIds = new Set(child.choiceSlotIds);
  const others = slots.filter(
    (slot) => slot.id !== current && !preferredIds.has(slot.id),
  );
  return { preferred, others };
}
