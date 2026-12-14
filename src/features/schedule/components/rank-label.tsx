import { formatRank, type ScheduleAssignment } from "../board";

/** 割り当ての希望順位。例：第1希望／第2希望（手動）／希望外（手動）。希望外は太字の注意色でも示す。 */
export function RankLabel({ assignment }: { assignment: ScheduleAssignment }) {
  const isOff = assignment.choiceRank === null;
  return (
    <span className={isOff ? "font-bold text-warning" : undefined}>
      {formatRank(assignment.choiceRank)}
      {assignment.source === "manual" && "（手動）"}
    </span>
  );
}
