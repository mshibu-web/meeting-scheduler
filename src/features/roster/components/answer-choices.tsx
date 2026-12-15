import { formatSlot } from "@/lib/format";
import type { RosterChild } from "../queries";

/** 管理者が確認する、1人分の希望時間帯（第1希望から順）。 */
export function AnswerChoices({
  id,
  child,
}: {
  id: string;
  child: RosterChild;
}) {
  return (
    <ol
      id={id}
      aria-label={`「${child.name}」の希望時間帯`}
      className="flex flex-col gap-1 text-sm"
    >
      {child.choices.map((choice, index) => (
        <li key={index} className="flex gap-3">
          <span className="w-16 shrink-0 font-bold text-primary">
            第{index + 1}希望
          </span>
          <span>{formatSlot(choice)}</span>
        </li>
      ))}
    </ol>
  );
}
