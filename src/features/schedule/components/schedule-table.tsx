"use client";

import { useState, type DragEvent } from "react";
import { Button } from "@/components/ui/button";
import { groupByJstDate } from "@/domain/datetime/jst";
import { formatDate, formatTimeRange } from "@/lib/format";
import {
  getDropKind,
  type DropKind,
  type ScheduleChild,
  type ScheduleSlot,
} from "../board";
import type { Schedule } from "../queries";
import { DragHandle, dragSourceProps, type DragHandlers } from "./drag-source";
import { RankLabel } from "./rank-label";

/** ドラッグ＆ドロップ（調整中のPCだけ）。落とした枠と園児で、変更のダイアログを開く。 */
export type ScheduleDrop = {
  handlers: DragHandlers;
  /** ドラッグ中の園児（していなければ null） */
  draggingChildId: string | null;
  onDrop: (childId: string, slotId: string) => void;
};

type ScheduleTableProps = {
  schedule: Schedule;
  /** 指定すると、各行に「変更」を出す（調整中だけ） */
  onMove?: (childId: string) => void;
  /** 読み込みが終わるまでは、押しても開けないため無効にする */
  isReady: boolean;
  dnd?: ScheduleDrop;
};

/** ドラッグ中に、落とすと何が起きるかを文字でも示す（色や枠線だけで伝えない）。 */
const DROP_LABELS: Record<DropKind, string> = {
  move: "ここに移動",
  swap: "ここに落とすと入れ替え",
  displace: "ここに移動（今の園児は要個別調整に）",
};

/** 日付ごとの日程（1行1枠）。空き枠も表示でき、希望順位は文字で示す。 */
export function ScheduleTable({
  schedule,
  onMove,
  isReady,
  dnd,
}: ScheduleTableProps) {
  const [showsEmpty, setShowsEmpty] = useState(true);
  const [hoverSlotId, setHoverSlotId] = useState<string | null>(null);
  const dragging = dnd?.draggingChildId
    ? schedule.children.find((child) => child.id === dnd.draggingChildId)
    : undefined;
  // ドラッグをやめたら、強調していた枠も忘れる（次のドラッグに持ち越さない）。
  if (!dragging && hoverSlotId !== null) setHoverSlotId(null);
  const childBySlot = new Map(
    schedule.children.flatMap((child) =>
      child.assignment ? [[child.assignment.slotId, child] as const] : [],
    ),
  );
  const days = groupByJstDate(
    schedule.slots.filter((slot) => showsEmpty || childBySlot.has(slot.id)),
  );

  return (
    <section aria-labelledby="schedule-heading" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="schedule-heading" className="text-xl font-bold">
          面談日程
        </h2>
        <label className="flex min-h-10 items-center gap-2">
          <input
            type="checkbox"
            checked={showsEmpty}
            onChange={(event) => setShowsEmpty(event.target.checked)}
            className="size-5 accent-primary"
          />
          空き枠も表示する
        </label>
      </div>
      {dnd && (
        <p className="hidden text-sm text-muted pointer-fine:block">
          <span aria-hidden="true">⠿ </span>
          の付いた園児名を枠へドラッグすると、移動・入れ替えができます。落とした後に、確認の画面が開きます。
        </p>
      )}
      {days.length === 0 && <p>割り当てられた園児はいません。</p>}
      {days.map(({ date, slots }) => (
        <table
          key={date}
          className="w-full table-fixed rounded-lg bg-surface text-left"
        >
          <caption className="mb-1 text-left font-bold">
            {formatDate(slots[0]!.startsAt)}
          </caption>
          <thead className="text-sm text-muted">
            <tr className="border-b border-divider">
              <th
                scope="col"
                className="w-32 px-3 py-2 font-normal sm:w-36 sm:px-4"
              >
                時刻
              </th>
              <th scope="col" className="px-3 py-2 font-normal sm:px-4">
                園児名
              </th>
              {/* 狭い画面では、希望は園児名の下に出す。 */}
              <th
                scope="col"
                className="w-40 px-4 py-2 font-normal max-sm:hidden"
              >
                希望
              </th>
              {onMove && (
                <th
                  scope="col"
                  className="w-20 px-3 py-2 font-normal sm:w-28 sm:px-4"
                >
                  <span className="sr-only">操作</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-divider">
            {slots.map((slot) => {
              const child = childBySlot.get(slot.id);
              const dropKind = dragging
                ? getDropKind(dragging, slot.id, child)
                : null;
              return (
                <ScheduleRow
                  key={slot.id}
                  slot={slot}
                  child={child}
                  onMove={onMove}
                  isReady={isReady}
                  dragHandlers={dnd?.handlers}
                  isDragged={dragging !== undefined && child === dragging}
                  dropKind={dropKind}
                  isHovered={dropKind !== null && hoverSlotId === slot.id}
                  onHover={(isOver) => setHoverSlotId(isOver ? slot.id : null)}
                  onDrop={() => {
                    setHoverSlotId(null);
                    if (dragging) dnd?.onDrop(dragging.id, slot.id);
                  }}
                />
              );
            })}
          </tbody>
        </table>
      ))}
    </section>
  );
}

type ScheduleRowProps = {
  slot: ScheduleSlot;
  /** この枠の園児（空き枠なら undefined） */
  child: ScheduleChild | undefined;
  onMove?: (childId: string) => void;
  isReady: boolean;
  /** 指定すると、園児名をつかんでドラッグできる */
  dragHandlers: DragHandlers | undefined;
  /** この行の園児をドラッグ中 */
  isDragged: boolean;
  /** ドラッグ中、この枠に落とすと何が起きるか（落とせなければ null） */
  dropKind: DropKind | null;
  /** ドラッグ中の園児がこの枠の上にある */
  isHovered: boolean;
  onHover: (isOver: boolean) => void;
  onDrop: () => void;
};

/** 日程の1行（1枠）：時刻・園児名・希望・操作と、ドラッグ＆ドロップの受け口。 */
function ScheduleRow({
  slot,
  child,
  onMove,
  isReady,
  dragHandlers,
  isDragged,
  dropKind,
  isHovered,
  onHover,
  onDrop,
}: ScheduleRowProps) {
  const dropProps = dropKind && {
    onDragOver: (event: DragEvent) => {
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      if (!isHovered) onHover(true);
    },
    onDragLeave: (event: DragEvent) => {
      // 行の中の別のセルに移っただけなら、強調を外さない（ちらつかないように）。
      if (event.currentTarget.contains(event.relatedTarget as Node | null)) {
        return;
      }
      onHover(false);
    },
    onDrop: (event: DragEvent) => {
      event.preventDefault();
      onDrop();
    },
  };

  return (
    <tr
      data-testid="schedule-row"
      className={
        isHovered
          ? "bg-primary-soft outline-3 -outline-offset-3 outline-primary"
          : dropKind
            ? "outline-2 -outline-offset-2 outline-primary outline-dashed"
            : isDragged
              ? "opacity-60"
              : undefined
      }
      {...dropProps}
    >
      <td className="px-3 py-2 tabular-nums sm:px-4">
        {formatTimeRange(slot)}
      </td>
      <td className="px-3 py-2 font-bold wrap-anywhere sm:px-4">
        {child ? (
          <>
            <span
              className="inline-flex items-center gap-2"
              {...dragSourceProps(child.id, dragHandlers)}
            >
              {dragHandlers && <DragHandle />}
              {child.name}
            </span>
            <span className="block text-sm font-normal sm:hidden">
              <RankLabel assignment={child.assignment!} />
            </span>
          </>
        ) : (
          <span className="font-normal text-muted">空き</span>
        )}
        {dropKind && (
          <span className="block text-sm font-bold text-primary-hover">
            {DROP_LABELS[dropKind]}
          </span>
        )}
      </td>
      <td className="px-4 py-2 text-sm max-sm:hidden">
        {child && <RankLabel assignment={child.assignment!} />}
      </td>
      {onMove && (
        <td className="px-3 py-2 sm:px-4">
          {child && (
            <Button
              variant="secondary"
              size="compact"
              aria-label={`「${child.name}」の面談日時を変更`}
              disabled={!isReady}
              onClick={() => onMove(child.id)}
            >
              変更
            </Button>
          )}
        </td>
      )}
    </tr>
  );
}
