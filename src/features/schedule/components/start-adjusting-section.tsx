"use client";

import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { WarningMessage } from "@/components/ui/warning-message";
import { startAdjusting } from "../actions";

type StartAdjustingSectionProps = {
  eventId: string;
  /** 対象の園児（対象外を除く）の数 */
  childCount: number;
  unansweredCount: number;
};

/** 回答締切の後の「日程調整を始める」。調整の開始と、1回目の自動調整を続けて行う。 */
export function StartAdjustingSection({
  eventId,
  childCount,
  unansweredCount,
}: StartAdjustingSectionProps) {
  const unanswered =
    unansweredCount > 0 ? (
      <WarningMessage>
        <p className="font-bold">未回答の園児が {unansweredCount}人います。</p>
        <p>
          未回答の園児には自動で割り当てません。調整の後、保護者と相談して手動で割り当てるか、名簿で対象外にしてください。
        </p>
      </WarningMessage>
    ) : null;

  return (
    <section
      aria-labelledby="start-adjusting-heading"
      className="flex flex-col items-start gap-3"
    >
      <h2 id="start-adjusting-heading" className="text-xl font-bold">
        日程調整の開始
      </h2>
      <p>
        回答の受付が終わりました。開始すると、回答した希望時間帯の中の面談枠に、面談日時を自動で割り当てます（
        {childCount}人中 {childCount - unansweredCount}人が回答済み）。
      </p>
      {unanswered}
      <ConfirmDialog
        triggerLabel="日程調整を始める"
        title="日程調整を始めますか？"
        confirmLabel="始める"
        pendingLabel="調整中…"
        onConfirm={() => startAdjusting(eventId)}
      >
        <p>
          回答した希望時間帯の中から、できるだけ多くの園児が、できるだけ上位の希望になるよう自動で割り当てます。希望した時間帯の外には割り当てません。
        </p>
        <p>
          割り当ては、確定するまで手動で変更でき、保護者には表示されません。
        </p>
        {unanswered}
      </ConfirmDialog>
    </section>
  );
}
