import { formatSlot } from "@/lib/format";
import type { SurveyWindow } from "../queries";

/** 選んだ希望を、第1希望から順に並べる。 */
export function ChoiceList({
  choices,
}: {
  choices: Omit<SurveyWindow, "id">[];
}) {
  return (
    <ol className="flex flex-col divide-y divide-divider rounded-lg border border-divider">
      {choices.map((choice, index) => (
        <li key={index} className="flex items-center gap-3 px-3 py-2">
          <span className="w-16 shrink-0 text-sm font-bold text-primary">
            第{index + 1}希望
          </span>
          <span className="font-bold">{formatSlot(choice)}</span>
        </li>
      ))}
    </ol>
  );
}
