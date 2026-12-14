import { formatSlot } from "@/lib/format";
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
 * 回答の内容（第1希望から順）と、それぞれの枠に今だれが入っているか（空きか）。
 * 今の割り当てから求めるため、手動の変更の後も最新になる。管理画面だけに出す。
 */
export function ChoiceDetails({
  id,
  child,
  scheduleChildren,
  slotById,
}: ChoiceDetailsProps) {
  const choices = describeChoices(child, scheduleChildren);
  if (choices.length === 0) {
    return (
      <p id={id} className="text-sm text-muted">
        未回答のため、希望の日時はありません。
      </p>
    );
  }
  return (
    <ol
      id={id}
      aria-label={`「${child.name}」さんの希望日時と、今の割り当て`}
      className="flex flex-col gap-1 text-sm"
    >
      {choices.map(({ rank, slotId, occupant }) => (
        <li
          key={slotId}
          className="grid grid-cols-[4.5rem_1fr] gap-x-3 sm:grid-cols-[4.5rem_14rem_1fr]"
        >
          <span className="font-bold text-primary">第{rank}希望</span>
          <span className="tabular-nums">
            {formatSlot(slotById.get(slotId)!)}
          </span>
          <span className="max-sm:col-start-2">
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
    </ol>
  );
}
