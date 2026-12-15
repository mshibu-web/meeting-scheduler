import type { Ref } from "react";
import { FieldError } from "@/components/ui/field-error";
import { FieldRow } from "@/components/ui/field-row";
import { StatusLine } from "@/components/ui/status-line";
import { TextField } from "@/components/ui/text-field";
import { fromJst, isValidDate } from "@/domain/datetime/jst";
import type { TimelineItem } from "@/domain/slots/timeline";
import { formatDate } from "@/lib/format";
import {
  getCopyFeedback,
  getDayFeedback,
  getMinutesFeedback,
} from "../feedback";
import type { EventSettingsInput } from "../schema";
import type { SettingsErrors } from "../validate-settings";
import type { Day } from "./day-fields";
import { MeetingDaysFields } from "./meeting-days-fields";
import { MeetingPeriodFields } from "./meeting-period-fields";
import { WindowMinutesField } from "./window-minutes-field";
import type { FeedbackState } from "@/components/ui/use-feedback";
import type { FeedbackTarget } from "./feedback-target";
import type { MeetingPeriodState } from "./use-meeting-period";

type ScheduleFieldsProps = {
  settings: EventSettingsInput;
  /** 実施日ごとの面談枠（入力の途中の日は null） */
  timelines: (TimelineItem[] | null)[];
  errors: SettingsErrors;
  periodState: MeetingPeriodState;
  periodRef: Ref<HTMLFieldSetElement>;
  feedback: FeedbackState<FeedbackTarget>;
  onChange: (settings: EventSettingsInput) => void;
};

/** 面談時間・面談期間・実施日ごとの時間。変えた結果を、変えた場所の近くに表示する。 */
export function ScheduleFields({
  settings,
  timelines,
  errors,
  periodState,
  periodRef,
  feedback: { showFeedback, feedbackOf },
  onChange,
}: ScheduleFieldsProps) {
  const { days } = settings;

  function changeMinutes(
    name: "meetingMinutes" | "bufferMinutes" | "windowMinutes",
  ) {
    return (value: string) => {
      const changed = { ...settings, [name]: value };
      onChange(changed);
      showFeedback("minutes", getMinutesFeedback(changed), {
        isTyping: name !== "windowMinutes",
      });
    };
  }

  function changeDay(index: number, day: Day) {
    const changed = { ...settings, days: days.with(index, day) };
    onChange(changed);
    showFeedback(`day-${index}`, getDayFeedback(settings, changed, index));
  }

  function copyTimesToAll(index: number) {
    const { startTime, endTime, breaks } = days[index];
    const changed = {
      ...settings,
      days: days.map(({ date }) => ({ date, startTime, endTime, breaks })),
    };
    onChange(changed);
    showFeedback(`day-${index}`, getCopyFeedback(changed, index));
  }

  function excludeDay(index: number) {
    const { date } = days[index];
    periodState.exclude(index);
    // 外した日のカードは消えるため、その位置に来る隣の日のカードで伝える。
    const neighbor = Math.min(index, days.length - 2);
    showFeedback(
      `day-${neighbor}`,
      isValidDate(date)
        ? `画面に反映しました（${formatDate(fromJst(date))}を除外）`
        : null,
    );
  }

  return (
    <>
      <FieldRow>
        <TextField
          label="1人あたりの面談時間（分）"
          hint="5分単位で入力してください。"
          type="number"
          min={5}
          step={5}
          required
          value={settings.meetingMinutes}
          error={errors.meetingMinutes}
          onChange={(event) =>
            changeMinutes("meetingMinutes")(event.target.value)
          }
        />
        <TextField
          label="面談と面談の間の準備時間（分）"
          hint="0にすると、準備時間なしになります。"
          type="number"
          min={0}
          step={5}
          required
          value={settings.bufferMinutes}
          error={errors.bufferMinutes}
          onChange={(event) =>
            changeMinutes("bufferMinutes")(event.target.value)
          }
        />
      </FieldRow>
      <WindowMinutesField
        value={settings.windowMinutes}
        error={errors.windowMinutes}
        onChange={changeMinutes("windowMinutes")}
      />
      <StatusLine message={feedbackOf("minutes")}>
        変更すると、すべての日の希望時間帯と面談枠に反映されます。
      </StatusLine>
      <MeetingPeriodFields
        ref={periodRef}
        state={periodState}
        days={days}
        feedback={feedbackOf("period")}
      />
      <FieldError message={errors.days} />
      <MeetingDaysFields
        days={days}
        timelines={timelines}
        errors={errors}
        feedbackOf={feedbackOf}
        onChangeDay={changeDay}
        onCopyToAll={copyTimesToAll}
        onExclude={excludeDay}
      />
    </>
  );
}
