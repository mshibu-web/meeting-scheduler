"use client";

import { useState } from "react";
import { useHydrated } from "@/components/ui/use-hydrated";
import { summarizeSchedule } from "../board";
import type { Schedule } from "../queries";
import { AttentionList } from "./attention-list";
import { ChildrenStatus } from "./children-status";
import type { DragHandlers } from "./drag-source";
import { MoveDialog } from "./move-dialog";
import { ScheduleActions } from "./schedule-actions";
import { ScheduleSummary } from "./schedule-summary";
import { ScheduleTable } from "./schedule-table";
import { useDragAutoScroll } from "./use-drag-auto-scroll";

type ScheduleBoardProps = {
  schedule: Schedule;
  /** 調整中だけ、変更・やり直し・確定ができる（確定後は見るだけ） */
  isEditable: boolean;
};

/** 変更のダイアログを開く要求（ドラッグ＆ドロップなら、落とした枠も）。 */
type MoveRequest = { childId: string; slotId?: string };

/**
 * 調整結果：状況のまとめ、要個別調整、園児ごとの状況、日付ごとの日程、変更・確定の操作。
 * 変更は、ボタンでもドラッグ＆ドロップでも、同じ変更のダイアログで確かめてから行う。
 */
export function ScheduleBoard({ schedule, isEditable }: ScheduleBoardProps) {
  const summary = summarizeSchedule(schedule.children, schedule.slots);
  const isReady = useHydrated();
  const [request, setRequest] = useState<MoveRequest | null>(null);
  // 開くたびに増やし、ダイアログに前の選択を持ち越させない。
  const [openCount, setOpenCount] = useState(0);
  const [draggingChildId, setDraggingChildId] = useState<string | null>(null);
  // 離れた日時へも移せるよう、ドラッグ中は画面の上下の端で自動スクロールする。
  useDragAutoScroll(draggingChildId !== null);
  const slotById = new Map(schedule.slots.map((slot) => [slot.id, slot]));

  const openMove = (childId: string, slotId?: string) => {
    setOpenCount(openCount + 1);
    setRequest({ childId, slotId });
  };
  const onMove = isEditable
    ? (childId: string) => openMove(childId)
    : undefined;
  const drag: DragHandlers = {
    onDragStart: setDraggingChildId,
    onDragEnd: () => setDraggingChildId(null),
  };
  const movingChild =
    schedule.children.find((child) => child.id === request?.childId) ?? null;

  return (
    <div className="flex flex-col gap-8">
      <ScheduleSummary
        summary={summary}
        excludedCount={schedule.excludedCount}
      />
      {isEditable && (
        <AttentionList
          scheduleChildren={schedule.children}
          slotById={slotById}
          onMove={openMove}
          isReady={isReady}
          drag={isReady ? drag : undefined}
        />
      )}
      <ChildrenStatus
        scheduleChildren={schedule.children}
        slotById={slotById}
        onMove={onMove}
        isReady={isReady}
      />
      <ScheduleTable
        schedule={schedule}
        onMove={onMove}
        isReady={isReady}
        dnd={
          isEditable && isReady
            ? {
                handlers: drag,
                draggingChildId,
                onDrop: (childId, slotId) => {
                  setDraggingChildId(null);
                  openMove(childId, slotId);
                },
              }
            : undefined
        }
      />
      {isEditable && (
        <>
          <ScheduleActions
            eventId={schedule.eventId}
            version={schedule.version}
            summary={summary}
          />
          <MoveDialog
            schedule={schedule}
            child={request ? movingChild : null}
            initialSlotId={request?.slotId}
            openCount={openCount}
            onClose={() => setRequest(null)}
          />
        </>
      )}
    </div>
  );
}
