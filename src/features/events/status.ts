import { getEndedAt, hasReached } from "@/domain/datetime/expiry";

export const EVENT_STATUSES = [
  "preparing",
  "collecting",
  "adjusting",
  "confirmed",
  "ended",
] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];

export const STATUS_LABELS: Record<EventStatus, string> = {
  preparing: "準備中",
  collecting: "回答受付中",
  adjusting: "日程調整中",
  confirmed: "日程確定",
  ended: "面談終了",
};

/** 自動終了の処理が遅れていても、期限を過ぎた案件は「面談終了」とする。 */
export function getCurrentStatus(
  event: { status: EventStatus; endedAt: Date | null; autoEndAt: Date },
  now: Date,
): EventStatus {
  return getEndedAt(event.endedAt, event.autoEndAt, now)
    ? "ended"
    : event.status;
}

/** 一覧に表示する「次にやること」。 */
export function getNextAction(
  status: EventStatus,
  answerDeadline: Date,
  now: Date,
): string {
  const isClosed = hasReached(answerDeadline, now);
  switch (status) {
    case "preparing":
      return isClosed
        ? "回答締切を過ぎています。設定で締切を変更してください。"
        : "設定を確認し、園児の名簿を登録してください。";
    case "collecting":
      return isClosed
        ? "回答の受付が終わりました。日程の調整を始めてください。"
        : "回答の状況を確認してください。";
    case "adjusting":
      return "日程を確認し、確定してください。";
    case "confirmed":
      return "面談が終わったら、案件を終了してください。";
    case "ended":
      return "終了しています。個人情報は、保存期間の後に自動で削除されます。";
  }
}
