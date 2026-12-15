"use client";

import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { WarningMessage } from "@/components/ui/warning-message";
import { formatFullDate } from "@/lib/format";
import { endEvent } from "../running-actions";

type EndEventSectionProps = {
  eventId: string;
  title: string;
  /** 日程を確定した案件か（確定後は「終了」、確定前は「中止」と示す） */
  isConfirmed: boolean;
  /** 確定した面談のうち、まだ終わっていないものの数 */
  remainingMeetingCount: number;
  /** 今終了した場合に、個人情報が削除される時点 */
  purgeAt: Date;
};

const END_TEXT = {
  heading: "面談の終了",
  description:
    "面談がすべて終わったら、案件を終了してください。終了し忘れても、最後の面談日の7日後に自動で終了します。",
  trigger: "面談を終了する",
  dialogTitle: "面談を終了しますか？",
  confirm: "終了する",
  pending: "終了中…",
};
const CANCEL_TEXT = {
  heading: "案件の中止",
  description:
    "面談を行わなくなった場合は、案件を中止できます。中止した案件は、元に戻せません。",
  trigger: "案件を中止する",
  dialogTitle: "この案件を中止しますか？",
  confirm: "中止する",
  pending: "中止中…",
};

/** 日程調整の画面の下の「面談の終了」「案件の中止」。 */
export function EndEventSection({
  eventId,
  title,
  isConfirmed,
  remainingMeetingCount,
  purgeAt,
}: EndEventSectionProps) {
  const text = isConfirmed ? END_TEXT : CANCEL_TEXT;

  return (
    <section
      aria-labelledby="end-event-heading"
      className="mt-10 flex flex-col items-start gap-3 border-t border-border pt-6"
    >
      <h2 id="end-event-heading" className="text-xl font-bold">
        {text.heading}
      </h2>
      <p>{text.description}</p>
      <ConfirmDialog
        triggerLabel={text.trigger}
        triggerVariant="secondary"
        title={text.dialogTitle}
        confirmLabel={text.confirm}
        pendingLabel={text.pending}
        tone="danger"
        onConfirm={() => endEvent(eventId)}
      >
        <p className="font-bold wrap-anywhere">「{title}」</p>
        {remainingMeetingCount > 0 && (
          <WarningMessage>
            <p className="font-bold">
              まだ終わっていない面談が{remainingMeetingCount}件あります。
            </p>
            <p>終了すると、保護者は確定した面談日時を確認できなくなります。</p>
          </WarningMessage>
        )}
        <ul className="list-disc pl-6">
          <li>
            すべての個別URLが使えなくなります。保護者がすでに開いている画面も使えなくなります。
          </li>
          <li>回答や日程は、変更できなくなります。</li>
          <li>
            個人情報は <strong>{formatFullDate(purgeAt)}</strong>{" "}
            に自動で削除されます。それまでは、管理者だけが見られます。
          </li>
        </ul>
        <p className="font-bold">元に戻すことはできません。</p>
      </ConfirmDialog>
    </section>
  );
}
