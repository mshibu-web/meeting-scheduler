"use client";

import { useId, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import type { ScheduleChild, ScheduleSlot } from "../board";
import { ChoiceDetails } from "./choice-details";

type ChildRowProps = {
  testId: string;
  child: ScheduleChild;
  scheduleChildren: readonly ScheduleChild[];
  slotById: ReadonlyMap<string, ScheduleSlot>;
  /** 名前の欄（ドラッグの印を付ける場合など） */
  name: ReactNode;
  /** 状況・理由の欄 */
  status: ReactNode;
  /** 操作の欄（なければ空ける） */
  action?: ReactNode;
};

/**
 * 園児1人分の行：名前・状況・「回答を見る」・操作の位置を、どの一覧でもそろえる。
 * 「回答を見る」で、第1〜第N希望と各枠の今の割り当てを開閉する（未回答なら出さない）。
 */
export function ChildRow({
  testId,
  child,
  scheduleChildren,
  slotById,
  name,
  status,
  action,
}: ChildRowProps) {
  const [isOpen, setIsOpen] = useState(false);
  const detailsId = useId();
  const hasChoices = child.choiceSlotIds.length > 0;

  return (
    <li data-testid={testId} className="flex flex-col gap-2 px-4 py-3">
      <div className="grid grid-cols-2 items-center gap-x-4 gap-y-2 sm:grid-cols-[11rem_1fr_9rem_10rem]">
        <div className="font-bold wrap-anywhere max-sm:col-span-2">{name}</div>
        <div className="text-sm max-sm:col-span-2">{status}</div>
        {/* 回答がなければ、PCでは位置をそろえるため空けておき、狭い画面では詰める。 */}
        <div className={hasChoices ? undefined : "max-sm:hidden"}>
          {hasChoices && (
            <Button
              variant="secondary"
              size="compact"
              aria-label={`「${child.name}」さんの回答を見る`}
              aria-expanded={isOpen}
              aria-controls={isOpen ? detailsId : undefined}
              onClick={() => setIsOpen(!isOpen)}
            >
              回答を見る {isOpen ? "▲" : "▼"}
            </Button>
          )}
        </div>
        <div>{action}</div>
      </div>
      {isOpen && hasChoices && (
        <div className="sm:pl-[12rem]">
          <ChoiceDetails
            id={detailsId}
            child={child}
            scheduleChildren={scheduleChildren}
            slotById={slotById}
          />
        </div>
      )}
    </li>
  );
}
