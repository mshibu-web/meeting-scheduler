import { WarningMessage } from "@/components/ui/warning-message";
import { SlotShortageNotice } from "@/features/events/components/slot-shortage-notice";
import { getSlotDemand } from "@/features/events/headcount";
import type { Roster } from "../queries";
import { countChildren, countResponses } from "../summary";

/** 予定人数・登録人数・面談枠の数と、人数の違いや枠の不足の知らせ。 */
export function RosterSummary({ roster }: { roster: Roster }) {
  const { activeCount, excludedCount } = countChildren(roster.children);
  const planned = roster.plannedChildCount;
  const slotDemand = getSlotDemand(roster.status, planned, activeCount);
  // 回答は受付開始後に届くため、準備中は出さない。
  const responses =
    roster.status === "preparing" ? null : countResponses(roster.children);

  return (
    <section aria-label="人数のまとめ" className="flex flex-col gap-3">
      <dl className="flex flex-wrap gap-x-8 gap-y-2 rounded-lg bg-surface p-4">
        <div>
          <dt className="text-sm text-muted">対象人数（予定）</dt>
          <dd className="text-lg font-bold">
            {planned === null ? "未設定" : `${planned}人`}
          </dd>
        </div>
        <div>
          <dt className="text-sm text-muted">登録人数</dt>
          <dd className="text-lg font-bold">
            {activeCount}人
            {excludedCount > 0 && (
              <span className="ml-1 text-base font-normal">
                （ほかに対象外 {excludedCount}人）
              </span>
            )}
          </dd>
        </div>
        <div>
          <dt className="text-sm text-muted">面談枠</dt>
          <dd className="text-lg font-bold">{roster.slotCount}枠</dd>
        </div>
        {responses && (
          <>
            <div>
              <dt className="text-sm text-muted">回答済み</dt>
              <dd className="text-lg font-bold">{responses.answered}人</dd>
            </div>
            <div>
              <dt className="text-sm text-muted">未回答</dt>
              <dd className="text-lg font-bold">{responses.unanswered}人</dd>
            </div>
            <div>
              <dt className="text-sm text-muted">回答率</dt>
              <dd className="text-lg font-bold">
                {responses.rate === null ? "−" : `${responses.rate}%`}
              </dd>
            </div>
          </>
        )}
      </dl>
      {planned !== null && planned !== activeCount && (
        <WarningMessage data-testid="headcount-gap">
          <p>
            <span className="font-bold">
              予定人数（{planned}人）と登録人数（{activeCount}
              人）が違います。
            </span>
            名簿か、面談設定の予定人数を確認してください。
          </p>
        </WarningMessage>
      )}
      {slotDemand && (
        <SlotShortageNotice slotCount={roster.slotCount} {...slotDemand} />
      )}
    </section>
  );
}
