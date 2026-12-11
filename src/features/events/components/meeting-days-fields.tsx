import type { TimelineItem } from "@/domain/slots/timeline";
import type { SettingsErrors } from "../validate-settings";
import { DayFields, type Day } from "./day-fields";
import type { FeedbackTarget } from "./feedback-target";

type MeetingDaysFieldsProps = {
  days: Day[];
  /** 実施日ごとの面談枠（入力の途中の日は null） */
  timelines: (TimelineItem[] | null)[];
  errors: SettingsErrors;
  feedbackOf: (target: FeedbackTarget) => string | null;
  onChangeDay: (index: number, day: Day) => void;
  onCopyToAll: (index: number) => void;
  /** その位置の日を「実施しない日」にする。 */
  onExclude: (index: number) => void;
};

/** 面談の実施日の一覧。 */
export function MeetingDaysFields({
  days,
  timelines,
  errors,
  feedbackOf,
  onChangeDay,
  onCopyToAll,
  onExclude,
}: MeetingDaysFieldsProps) {
  return days.map((day, index) => (
    <DayFields
      key={index}
      number={index + 1}
      day={day}
      timeline={timelines[index]}
      feedback={feedbackOf(`day-${index}`)}
      errorOf={(name) => errors[`days.${index}.${name}`]}
      onChange={(changed) => onChangeDay(index, changed)}
      onCopy={days.length > 1 ? () => onCopyToAll(index) : undefined}
      onRemove={() => onExclude(index)}
    />
  ));
}
