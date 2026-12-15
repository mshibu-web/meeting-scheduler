"use client";

import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { WarningMessage } from "@/components/ui/warning-message";
import { formatFullDate } from "@/lib/format";
import { deleteEndedEvent } from "../running-actions";

type DeleteEndedEventSectionProps = {
  eventId: string;
  title: string;
  /** 対象外を除いた園児の数 */
  childCount: number;
  responseCount: number;
  /** 日程表があるか（あれば、削除の前の印刷を案内する） */
  hasPrintableSchedule: boolean;
  /** 削除しなかった場合に、自動で削除される時点 */
  purgeAt: Date;
};

/** 終了した案件の「案件の削除」。自動削除を待たずに、個人情報をすべて削除する。 */
export function DeleteEndedEventSection({
  eventId,
  title,
  childCount,
  responseCount,
  hasPrintableSchedule,
  purgeAt,
}: DeleteEndedEventSectionProps) {
  return (
    <section
      aria-labelledby="delete-ended-event-heading"
      className="mt-10 flex flex-col items-start gap-3 border-t border-border pt-6"
    >
      <h2 id="delete-ended-event-heading" className="text-xl font-bold">
        案件の削除
      </h2>
      <p>
        何もしなくても {formatFullDate(purgeAt)}{" "}
        に自動で削除されます。それまで待たずに、今すぐ削除することもできます。
      </p>
      <ConfirmDialog
        triggerLabel="この案件を今すぐ削除"
        title="この案件を削除しますか？"
        confirmLabel="削除する"
        pendingLabel="削除中…"
        tone="danger"
        onConfirm={() => deleteEndedEvent(eventId)}
      >
        <p className="font-bold wrap-anywhere">「{title}」</p>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
          <dt>対象の園児</dt>
          <dd className="font-bold">{childCount}人</dd>
          <dt>回答済み</dt>
          <dd className="font-bold">{responseCount}人</dd>
        </dl>
        <WarningMessage>
          <p className="font-bold">削除すると、復元できません。</p>
          <p>
            園児名・回答・面談日時・個別URLなど、この案件の情報がすべて削除されます。
          </p>
        </WarningMessage>
        {hasPrintableSchedule && (
          <p>日程表が必要な場合は、先に印刷してください。</p>
        )}
      </ConfirmDialog>
    </section>
  );
}
