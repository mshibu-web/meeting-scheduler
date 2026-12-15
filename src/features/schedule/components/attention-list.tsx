import { Button } from "@/components/ui/button";
import { WarningMessage } from "@/components/ui/warning-message";
import {
  formatAttentionReason,
  getAttentionReason,
  type ScheduleChild,
  type ScheduleSlot,
} from "../board";
import { ChildRow } from "./child-row";
import { DragHandle, dragSourceProps, type DragHandlers } from "./drag-source";

type AttentionListProps = {
  scheduleChildren: readonly ScheduleChild[];
  slotById: ReadonlyMap<string, ScheduleSlot>;
  onMove: (childId: string) => void;
  /** 読み込みが終わるまでは、押しても開けないため無効にする */
  isReady: boolean;
  /** ドラッグ＆ドロップ（読み込みが終わるまでは渡さず、つかめないようにする） */
  drag?: DragHandlers;
};

/**
 * 要個別調整の園児（未回答の園児と、希望した時間帯に入れなかった園児）。
 * 日程の上に表示し、理由・回答の内容を確かめて、そこから日時を割り当てられるようにする。
 */
export function AttentionList({
  scheduleChildren,
  slotById,
  onMove,
  isReady,
  drag,
}: AttentionListProps) {
  const targets = scheduleChildren.flatMap((child) => {
    const reason = getAttentionReason(
      child,
      scheduleChildren,
      slotById.values(),
    );
    return reason ? [{ child, reason }] : [];
  });
  if (targets.length === 0) return null;

  return (
    <section
      aria-labelledby="attention-heading"
      className="flex flex-col gap-3"
    >
      <h2 id="attention-heading" className="text-xl font-bold">
        要個別調整（{targets.length}人）
      </h2>
      <WarningMessage>
        <p>
          保護者と相談して日時を割り当てるか、名簿で対象外にしてください。全員の日時が決まるまで、確定できません。
        </p>
      </WarningMessage>
      <ul className="divide-y divide-divider rounded-lg bg-surface">
        {targets.map(({ child, reason }) => {
          const isUnanswered = reason.kind === "unanswered";
          return (
            <ChildRow
              key={child.id}
              testId="attention-child"
              child={child}
              scheduleChildren={scheduleChildren}
              slotById={slotById}
              name={
                <span
                  className="flex items-center gap-2"
                  {...dragSourceProps(child.id, drag)}
                >
                  {drag && <DragHandle />}
                  {child.name}
                </span>
              }
              status={
                <span
                  className={
                    isUnanswered ? "font-bold text-warning" : undefined
                  }
                >
                  {isUnanswered && <span aria-hidden="true">⚠ </span>}
                  {formatAttentionReason(reason)}
                </span>
              }
              action={
                <Button
                  variant="secondary"
                  size="compact"
                  aria-label={`「${child.name}」に日時を割り当てる`}
                  disabled={!isReady}
                  onClick={() => onMove(child.id)}
                >
                  日時を割り当てる
                </Button>
              }
            />
          );
        })}
      </ul>
    </section>
  );
}
