import { startOfJstDayAfter } from "./jst";

/** 確定した案件：最終面談日から自動終了までの日数 */
const CONFIRMED_AUTO_END_DAYS = 7;
/** 確定されないまま放置された案件：最後の枠の日から自動終了までの日数 */
const ABANDONED_AUTO_END_DAYS = 30;
/** 終了した日から個人情報の削除までの日数 */
const PURGE_DAYS = 30;

/** 確定した案件が自動で終了する時点。 */
export function getConfirmedAutoEndAt(lastMeetingAt: Date): Date {
  return startOfJstDayAfter(lastMeetingAt, CONFIRMED_AUTO_END_DAYS);
}

/** 確定されていない案件が自動で終了する時点。枠がなければ作成日から数える。 */
export function getAbandonedAutoEndAt(
  lastSlotAt: Date | null,
  createdAt: Date,
): Date {
  return startOfJstDayAfter(lastSlotAt ?? createdAt, ABANDONED_AUTO_END_DAYS);
}

/** 個人情報を削除する時点。 */
export function getPurgeAt(endedAt: Date): Date {
  return startOfJstDayAfter(endedAt, PURGE_DAYS);
}

/**
 * 案件が終了した時点を返す。まだ終了していなければ null。
 * 自動終了の処理が遅れても、本来の終了時点を返す（期限は延びない）。
 */
export function getEndedAt(
  manualEndedAt: Date | null,
  autoEndAt: Date,
  now: Date,
): Date | null {
  if (manualEndedAt !== null && manualEndedAt < autoEndAt) return manualEndedAt;
  return hasReached(autoEndAt, now) ? autoEndAt : null;
}

/** 日程を確定できるか。確定した瞬間に自動終了する日程は確定できない。 */
export function canConfirmSchedule(lastMeetingAt: Date, now: Date): boolean {
  return !hasReached(getConfirmedAutoEndAt(lastMeetingAt), now);
}

/** 回答締切として設定できるか。最初の枠より前でなければならない。 */
export function isValidAnswerDeadline(
  deadline: Date,
  firstSlotAt: Date,
): boolean {
  return deadline < firstSlotAt;
}

/** 期限に達したか。期限ちょうどの時点で「達した」とする（締切・終了・削除で共通）。 */
export function hasReached(limit: Date, now: Date): boolean {
  return now >= limit;
}
