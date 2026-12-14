"use client";

import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { WarningMessage } from "@/components/ui/warning-message";
import { confirmSchedule, runAutoSchedule } from "../actions";
import type { summarizeSchedule } from "../board";

type ScheduleActionsProps = {
  eventId: string;
  /** 見ている日程の変更番号（ほかの画面で変更されていれば、DBが拒否する） */
  version: number;
  summary: ReturnType<typeof summarizeSchedule>;
};

/** 自動調整のやり直しと、日程の確定。 */
export function ScheduleActions({
  eventId,
  version,
  summary,
}: ScheduleActionsProps) {
  return (
    <>
      <section
        aria-labelledby="auto-schedule-heading"
        className="flex flex-col items-start gap-3"
      >
        <h2 id="auto-schedule-heading" className="text-xl font-bold">
          自動調整のやり直し
        </h2>
        <p>
          手動の変更を取り消して、自動調整の結果に戻します。名簿で対象外にした園児も反映します。同じ回答からは、何度実行しても同じ結果になります。
        </p>
        <ConfirmDialog
          triggerLabel="自動調整をやり直す"
          triggerVariant="secondary"
          title="自動調整をやり直しますか？"
          confirmLabel="やり直す"
          pendingLabel="調整中…"
          onConfirm={() => runAutoSchedule(eventId, version)}
        >
          {summary.manualCount > 0 ? (
            <WarningMessage>
              <p className="font-bold">
                手動で変更した割り当て（{summary.manualCount}
                人分）は、自動調整の結果に置き換わります。
              </p>
              <p>希望外の日時にした割り当ても、取り消されます。</p>
            </WarningMessage>
          ) : (
            <p>今の割り当ては、自動調整の結果に置き換わります。</p>
          )}
        </ConfirmDialog>
      </section>
      <section
        aria-labelledby="confirm-heading"
        className="flex flex-col items-start gap-3"
      >
        <h2 id="confirm-heading" className="text-xl font-bold">
          日程の確定
        </h2>
        {!summary.isConsistent ? (
          // 食い違いが解消するまで（画面を更新するまで）確定させない。
          <WarningMessage>
            <p className="font-bold">
              表示中の内容に食い違いがあるため、確定できません。画面を更新してください。
            </p>
          </WarningMessage>
        ) : summary.attentionCount > 0 ? (
          <WarningMessage>
            <p className="font-bold">
              面談日時が決まっていない園児が {summary.attentionCount}
              人いるため、確定できません。
            </p>
            <p>
              「要個別調整」から日時を割り当てるか、名簿で対象外にしてください。
            </p>
          </WarningMessage>
        ) : (
          <>
            <p>
              確定すると、保護者が個別URLから確定した日時を確認できるようになります。
            </p>
            <ConfirmDialog
              triggerLabel="日程を確定する"
              title="日程を確定しますか？"
              confirmLabel="確定する"
              pendingLabel="確定中…"
              onConfirm={() => confirmSchedule(eventId, version)}
            >
              <p>
                {summary.assignedCount}
                人全員の面談日時が決まっています。
              </p>
              <WarningMessage>
                <p className="font-bold">
                  確定した後は、日程を変更できません。
                </p>
              </WarningMessage>
            </ConfirmDialog>
          </>
        )}
      </section>
    </>
  );
}
