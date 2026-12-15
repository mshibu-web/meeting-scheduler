import { Button } from "@/components/ui/button";
import { formatSlot } from "@/lib/format";
import {
  formatAttentionReason,
  getAttentionReason,
  type ScheduleChild,
  type ScheduleSlot,
} from "../board";
import { ChildRow } from "./child-row";
import { RankLabel } from "./rank-label";

type ChildrenStatusProps = {
  scheduleChildren: readonly ScheduleChild[];
  slotById: ReadonlyMap<string, ScheduleSlot>;
  /** 指定すると、各行に「変更」を出す（調整中だけ） */
  onMove?: (childId: string) => void;
  isReady: boolean;
};

/**
 * 対象の園児全員の調整状況（登録した順）。名簿の画面に戻らずに確認できるよう、
 * 日程調整の画面に置く。情報が多いため、初めは閉じておく。
 */
export function ChildrenStatus({
  scheduleChildren,
  slotById,
  onMove,
  isReady,
}: ChildrenStatusProps) {
  return (
    <details className="group rounded-lg bg-surface">
      <summary className="flex min-h-12 cursor-pointer items-center gap-2 px-4 font-bold focus-visible:outline-3 focus-visible:outline-primary">
        <span aria-hidden="true" className="group-open:rotate-90">
          ▶
        </span>
        園児ごとの状況（{scheduleChildren.length}人）
      </summary>
      <ul className="divide-y divide-divider border-t border-divider">
        {scheduleChildren.map((child) => (
          <ChildRow
            key={child.id}
            testId="child-status"
            child={child}
            scheduleChildren={scheduleChildren}
            slotById={slotById}
            name={child.name}
            status={
              <ChildStatus
                child={child}
                scheduleChildren={scheduleChildren}
                slotById={slotById}
              />
            }
            action={
              onMove && (
                <Button
                  variant="secondary"
                  size="compact"
                  // 日程の一覧の「変更」と区別できる名前にする（読み上げで同じ名前が並ばないように）。
                  aria-label={`「${child.name}」の面談日時を変更（園児ごとの状況）`}
                  disabled={!isReady}
                  onClick={() => onMove(child.id)}
                >
                  変更
                </Button>
              )
            }
          />
        ))}
      </ul>
    </details>
  );
}

/** 例：1月18日(月) 14:20〜14:35・第2希望／⚠ 要個別調整（未回答） */
function ChildStatus({
  child,
  scheduleChildren,
  slotById,
}: {
  child: ScheduleChild;
  scheduleChildren: readonly ScheduleChild[];
  slotById: ReadonlyMap<string, ScheduleSlot>;
}) {
  const reason = getAttentionReason(child, scheduleChildren, slotById.values());
  if (reason) {
    return (
      <span className="font-bold text-warning">
        <span aria-hidden="true">⚠ </span>
        要個別調整（{formatAttentionReason(reason)}）
      </span>
    );
  }
  const assignment = child.assignment!;
  return (
    <>
      {formatSlot(slotById.get(assignment.slotId)!)}・
      <RankLabel assignment={assignment} />
    </>
  );
}
