import { formatSlot, formatTimeRange } from "@/lib/format";
import {
  describeChoices,
  formatRank,
  type ScheduleChild,
  type ScheduleSlot,
} from "../board";

type ChoiceDetailsProps = {
  id: string;
  child: ScheduleChild;
  scheduleChildren: readonly ScheduleChild[];
  slotById: ReadonlyMap<string, ScheduleSlot>;
};

/**
 * 回答の内容（第1希望から順の時間帯）と、それぞれの時間帯の枠に今だれが入っているか（空きか）。
 * 今の割り当てから求めるため、手動の変更の後も最新になる。管理画面だけに出す。
 */
export function ChoiceDetails({
  id,
  child,
  scheduleChildren,
  slotById,
}: ChoiceDetailsProps) {
  const choices = describeChoices(child, scheduleChildren, slotById.values());
  if (choices.length === 0) {
    return (
      <p id={id} className="text-sm text-muted">
        未回答のため、希望の時間帯はありません。
      </p>
    );
  }
  return (
    <ol
      id={id}
      aria-label={`「${child.name}」さんの希望時間帯と、今の割り当て`}
      className="flex flex-col gap-2 text-sm"
    >
      {choices.map(({ rank, window, slots }) => (
        <li
          key={window.id}
          className="grid grid-cols-[4.5rem_1fr] gap-x-3 gap-y-1"
        >
          <span className="font-bold text-primary">第{rank}希望</span>
          <span className="font-bold tabular-nums">{formatSlot(window)}</span>
          <ul
            aria-label={`第${rank}希望の時間帯の枠`}
            className="col-start-2 flex flex-col gap-1"
          >
            {slots.map(({ slot, occupant }) => (
              <li
                key={slot.id}
                className="grid grid-cols-[7rem_1fr] gap-x-3 tabular-nums"
              >
                <span>{formatTimeRange(slot)}</span>
                <span>
                  {occupant === null ? (
                    <span className="font-bold">空き</span>
                  ) : occupant.id === child.id ? (
                    <span className="font-bold">この園児を割り当て中</span>
                  ) : (
                    `${occupant.name}（${formatRank(occupant.choiceRank)}）`
                  )}
                </span>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}
