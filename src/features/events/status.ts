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

/** 管理者が終了・中止できる状態（DB関数 end_event と同じ範囲）。準備中は中止ではなく削除する。 */
export function canEnd(status: EventStatus): boolean {
  return ["collecting", "adjusting", "confirmed"].includes(status);
}

export type NextAction = {
  message: string;
  /** その操作を行う画面 */
  link: { label: string; href: string };
};

/** 一覧に表示する「次にやること」。 */
export function getNextAction(
  event: {
    id: string;
    status: EventStatus;
    answerDeadline: Date;
    /** 対象外を除いた園児の数 */
    childCount: number;
  },
  now: Date,
): NextAction {
  const isClosed = hasReached(event.answerDeadline, now);
  const settingsHref = `/admin/${event.id}/settings`;
  const rosterHref = `/admin/${event.id}/responses`;
  const scheduleHref = `/admin/${event.id}/schedule`;
  switch (event.status) {
    case "preparing":
      if (isClosed) {
        return {
          message: "回答締切を過ぎています。",
          link: { label: "回答締切を変更する", href: settingsHref },
        };
      }
      return event.childCount === 0
        ? {
            message: "名簿に園児を登録してください。",
            link: { label: "名簿を登録する", href: rosterHref },
          }
        : {
            message: "日程と名簿を確認し、回答の受付を開始してください。",
            link: {
              label: "回答受付を開始する",
              href: `${settingsHref}#start-collecting`,
            },
          };
    case "collecting":
      return isClosed
        ? {
            message: "回答の受付が終わりました。日程の調整を始めてください。",
            link: { label: "日程調整を始める", href: scheduleHref },
          }
        : {
            message: "回答の状況を確認してください。",
            link: { label: "名簿・回答を開く", href: rosterHref },
          };
    case "adjusting":
      return {
        message: "日程を確認し、確定してください。",
        link: { label: "日程を調整する", href: scheduleHref },
      };
    case "confirmed":
      return {
        message: "面談が終わったら、案件を終了してください。",
        link: { label: "日程を確認・終了する", href: scheduleHref },
      };
    case "ended":
      return {
        message:
          "終了しています。必要な内容は、削除の予定日より前に確認してください。",
        link: { label: "日程を見る", href: scheduleHref },
      };
  }
}
