import { generateSlots, type Slot } from "@/domain/slots/generate";
import { findSlotSettingsErrors } from "@/domain/slots/settings";
import { formatDate, formatTime } from "@/lib/format";
import type { EventSettingsInput } from "../schema";
import { SlotShortageWarning } from "./slot-shortage-warning";

type SlotPreviewProps = { settings: EventSettingsInput; childCount: number };

/** 入力中の設定からできる面談枠の数と時刻。 */
export function SlotPreview({ settings, childCount }: SlotPreviewProps) {
  const slots = previewSlots(settings);
  const requiredChoices = Number(settings.requiredChoices);

  return (
    <div className="flex flex-col gap-2">
      <p aria-live="polite" className="text-lg font-bold">
        {slots
          ? `面談枠：${slots.length}個`
          : "面談枠：日程を正しく入力すると、ここに数が表示されます。"}
      </p>
      {slots && slots.length > 0 && (
        <>
          <SlotShortageWarning
            slotCount={slots.length}
            childCount={childCount}
          />
          {slots.length < requiredChoices && (
            <p className="font-bold text-danger">
              <span aria-hidden="true">⚠ </span>
              面談枠が必須回答数より少ないため、このままでは回答の受付を始められません。
            </p>
          )}
          <details>
            <summary className="cursor-pointer py-2 text-primary">
              面談枠の時刻を見る
            </summary>
            <ul className="flex flex-col gap-2">
              {groupByDate(slots).map(([date, times]) => (
                <li key={date}>
                  <span className="font-bold">{date}</span>
                  <span className="ml-3">{times.join("、")}</span>
                </li>
              ))}
            </ul>
          </details>
        </>
      )}
    </div>
  );
}

/** 入力の途中などで、枠を作れない場合は null を返す。 */
function previewSlots(input: EventSettingsInput): Slot[] | null {
  const settings = {
    days: input.days,
    meetingMinutes: Number(input.meetingMinutes),
    bufferMinutes: Number(input.bufferMinutes),
  };
  if (findSlotSettingsErrors(settings).length > 0) return null;
  return generateSlots(settings);
}

function groupByDate(slots: Slot[]): [date: string, times: string[]][] {
  const groups = new Map<string, string[]>();
  for (const { startsAt } of slots) {
    const date = formatDate(startsAt);
    groups.set(date, [...(groups.get(date) ?? []), formatTime(startsAt)]);
  }
  return [...groups];
}
