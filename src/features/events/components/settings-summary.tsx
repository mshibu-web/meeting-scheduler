import { countSlots, type TimelineItem } from "@/domain/slots/timeline";
import { getNeededSlotCount } from "../headcount";
import { SlotShortageNotice } from "./slot-shortage-notice";

type SettingsSummaryProps = {
  /** 実施日ごとの面談枠（入力の途中の日は null） */
  timelines: (TimelineItem[] | null)[];
  /** 入力中の予定人数（未入力なら null） */
  plannedChildCount: number | null;
  childCount: number;
  requiredChoices: number;
};

/** 対象人数と面談枠の数、足りているかのまとめ。PCでは画面の右に固定する。 */
export function SettingsSummary({
  timelines,
  plannedChildCount,
  childCount,
  requiredChoices,
}: SettingsSummaryProps) {
  const slotCount = timelines.reduce(
    (sum, items) => sum + (items ? countSlots(items) : 0),
    0,
  );
  const neededCount = getNeededSlotCount(plannedChildCount, childCount);

  return (
    <section
      aria-label="まとめ"
      className="flex flex-col gap-3 rounded-2xl border-t-4 border-brand bg-surface p-4 shadow-sm sm:p-6 lg:sticky lg:top-4 lg:col-start-2 lg:row-span-4 lg:row-start-1"
    >
      <h2 className="text-lg font-bold">まとめ</h2>
      <div className="flex flex-col gap-3">
        <dl className="grid grid-cols-[1fr_auto] items-baseline gap-x-4 gap-y-2">
          <dt>対象人数（予定）</dt>
          <dd className="text-right">
            <BigNumber>{plannedChildCount ?? "—"}</BigNumber>人
          </dd>
          {childCount > 0 && (
            <>
              <dt>登録済みの園児</dt>
              <dd className="text-right">
                <BigNumber>{childCount}</BigNumber>人
              </dd>
            </>
          )}
          <dt>面談枠</dt>
          <dd className="text-right text-primary">
            <BigNumber>{slotCount}</BigNumber>枠
          </dd>
        </dl>
        {timelines.length === 0 ? (
          <p className="text-sm text-muted">
            面談期間を実施日に反映すると、面談枠の数が表示されます。
          </p>
        ) : timelines.includes(null) ? (
          <p className="text-sm">
            入力の途中の日があります。その日の枠は、数に含まれていません。
          </p>
        ) : (
          <SlotShortageNotice
            slotCount={slotCount}
            neededCount={neededCount}
            isStarted={false}
          />
        )}
        {neededCount > 0 && slotCount >= neededCount && (
          <div>
            <p className="font-bold">
              <span aria-hidden="true">✓ </span>
              人数分の枠があります
            </p>
            <p className="text-sm text-muted">
              全員が希望どおりになるとは限りません。
            </p>
          </div>
        )}
        {slotCount > 0 && slotCount < requiredChoices && (
          <p className="font-bold text-danger">
            <span aria-hidden="true">⚠ </span>
            面談枠が必須回答数より少ないため、このままでは回答の受付を始められません。
          </p>
        )}
      </div>
    </section>
  );
}

function BigNumber({ children }: { children: number | string }) {
  return <span className="text-3xl font-bold">{children}</span>;
}
