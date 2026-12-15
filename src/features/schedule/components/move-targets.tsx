"use client";

import { WarningMessage } from "@/components/ui/warning-message";
import { groupByJstDate } from "@/domain/datetime/jst";
import { formatDate, formatSlot, formatTimeRange } from "@/lib/format";
import {
  formatRank,
  rankOfSlot,
  type ChildMove,
  type ScheduleChild,
  type ScheduleSlot,
} from "../board";

// 面談日時の変更のダイアログの中身：移る先の選択肢、変更の内容、保護者との合意の確認。

type TargetGroupProps = {
  legend: string;
  emptyText: string;
  slots: ScheduleSlot[];
  child: ScheduleChild;
  childBySlot: Map<string, ScheduleChild>;
  target: string | null;
  onChange: (slotId: string) => void;
  /** 希望外の枠は多くなるため、日付ごとに見出しを付ける */
  groupsByDate?: boolean;
};

export function TargetGroup({
  legend,
  emptyText,
  slots,
  child,
  childBySlot,
  target,
  onChange,
  groupsByDate = false,
}: TargetGroupProps) {
  const option = (slot: ScheduleSlot) => {
    const occupant = childBySlot.get(slot.id);
    const rank = rankOfSlot(child, slot);
    return (
      <label
        key={slot.id}
        className="flex min-h-12 items-start gap-2 rounded-lg border border-border px-3 py-2 has-checked:border-primary has-checked:bg-primary-soft"
      >
        <input
          type="radio"
          name="move-target"
          checked={target === slot.id}
          onChange={() => onChange(slot.id)}
          className="mt-1 size-5 shrink-0 accent-primary"
        />
        <span className="flex flex-col">
          <span className="font-bold tabular-nums">
            {rank !== null && (
              // 選んだときの淡いブルーの背景でも読みやすいよう、濃い青にする（docs/design.md 8章）。
              <span className="text-primary-hover">第{rank}希望　</span>
            )}
            {groupsByDate ? formatTimeRange(slot) : formatSlot(slot)}
          </span>
          <span className="text-sm text-muted">
            {occupant ? `「${occupant.name}」さんと入れ替え` : "空き"}
          </span>
        </span>
      </label>
    );
  };

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 font-bold">{legend}</legend>
      {slots.length === 0 && <p className="text-sm text-muted">{emptyText}</p>}
      {groupsByDate
        ? groupByJstDate(slots).map(({ date, slots: daySlots }) => (
            <div key={date} className="flex flex-col gap-2">
              <p className="text-sm font-bold">
                {formatDate(daySlots[0]!.startsAt)}
              </p>
              {daySlots.map(option)}
            </div>
          ))
        : slots.map(option)}
    </fieldset>
  );
}

/** 変更の内容：園児ごとに、今の日時・希望順位 → 変更後。 */
export function MovePreview({
  moves,
  slotById,
  childId,
}: {
  moves: ChildMove[];
  slotById: Map<string, ScheduleSlot>;
  childId: string;
}) {
  const describe = (slotId: string | null, rank: number | null) =>
    slotId === null
      ? "なし（要個別調整）"
      : `${formatSlot(slotById.get(slotId)!)}（${formatRank(rank)}）`;
  const displaced = moves.find(
    (move) => move.childId !== childId && move.toSlotId === null,
  );

  return (
    <section aria-label="変更の内容" className="flex flex-col gap-2">
      <p className="font-bold">変更の内容</p>
      <ul className="flex flex-col gap-2 rounded-lg bg-background p-3 text-sm">
        {moves.map((move) => (
          <li key={move.childId}>
            <span className="font-bold">「{move.name}」さん</span>
            <br />
            {describe(move.fromSlotId, move.fromRank)}
            <span aria-label="から">　→　</span>
            <span
              className={
                move.isOffPreference ? "font-bold text-warning" : "font-bold"
              }
            >
              {describe(move.toSlotId, move.toRank)}
            </span>
          </li>
        ))}
      </ul>
      {displaced && (
        <WarningMessage>
          <p className="font-bold">
            「{displaced.name}」さんは面談日時がなくなり、要個別調整になります。
          </p>
          <p>変更した後で、別の日時を割り当ててください。</p>
        </WarningMessage>
      )}
    </section>
  );
}

type AgreementCheckProps = {
  /** 希望外の日時になる園児 */
  offPreference: readonly ChildMove[];
  isAgreed: boolean;
  onChange: (isAgreed: boolean) => void;
};

/**
 * 希望外の日時になる園児がいるときの、保護者との合意の確認。
 * チェックしないと保存できない（DBも合意のない希望外の割り当てを拒否する）。
 */
export function AgreementCheck({
  offPreference,
  isAgreed,
  onChange,
}: AgreementCheckProps) {
  if (offPreference.length === 0) return null;
  return (
    <WarningMessage>
      <p className="font-bold">希望外の日時になる園児がいます。</p>
      <p>保護者と合意してから変更してください。</p>
      <label className="mt-2 flex items-start gap-2 font-bold text-foreground">
        <input
          type="checkbox"
          checked={isAgreed}
          onChange={(event) => onChange(event.target.checked)}
          className="mt-1 size-5 shrink-0 accent-primary"
        />
        {offPreference.map((move) => `「${move.name}」さん`).join("・")}
        の保護者と、この日時で合意済みです
      </label>
    </WarningMessage>
  );
}
