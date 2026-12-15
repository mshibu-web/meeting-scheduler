"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/features/auth/queries";
import { toUserMessage } from "@/lib/db-error";
import { createSessionClient } from "@/lib/supabase/session-client";
import { getEvent } from "./queries";
import {
  validateDeadlineExtension,
  validateEventNames,
  type EventNames,
} from "./running-settings";

// 回答受付の開始後に行う、案件の操作。所有者・状態・期限は、DB関数が行をロックして検査する。

/** 失敗したときに画面に表示する文。成功したら undefined。 */
type ActionResult = { error: string } | undefined;

const INVALID_INPUT = {
  error: "入力内容を確認してください。画面を更新してください。",
};
const isEventId = (eventId: string) => z.uuid().safeParse(eventId).success;

/**
 * 案件を終了する（確定後は面談の終了、受付中・調整中は中止）。
 * 個別URLと、保護者が開いている画面のCookieは、その時点で使えなくなる。
 */
export async function endEvent(eventId: string): Promise<ActionResult> {
  await requireAdmin();
  if (!isEventId(eventId)) return INVALID_INPUT;
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("end_event", { p_event_id: eventId });
  return finish("end_event", error);
}

/**
 * 終了した案件を、自動削除を待たずに削除する。園児・回答などの関連データも、DBで連鎖して削除される。
 * 成功したら一覧へ移動し、「案件を削除しました」と表示する（値は、続けて削除しても毎回表示するための印）。
 */
export async function deleteEndedEvent(eventId: string): Promise<ActionResult> {
  await requireAdmin();
  if (!isEventId(eventId)) return INVALID_INPUT;
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("delete_ended_event", {
    p_event_id: eventId,
  });
  if (error) return { error: toUserMessage("delete_ended_event", error) };
  redirect(`/admin?deleted=${Date.now()}`);
}

/** 面談名・クラス名の誤字を修正する。 */
export async function renameEvent(
  eventId: string,
  input: EventNames,
): Promise<ActionResult> {
  await requireAdmin();
  const result = validateEventNames(input);
  if (!isEventId(eventId) || "errors" in result) return INVALID_INPUT;
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("rename_event", {
    p_event_id: eventId,
    p_title: result.names.title,
    p_class_name: result.names.className,
  });
  return finish("rename_event", error);
}

/** 回答締切を延長する（"2027-01-12T17:00" の形で受け取る）。 */
export async function extendAnswerDeadline(
  eventId: string,
  input: string,
): Promise<ActionResult> {
  await requireAdmin();
  if (!isEventId(eventId) || !z.string().safeParse(input).success) {
    return INVALID_INPUT;
  }
  const now = new Date();
  const event = await getEvent(eventId, now);
  const result = validateDeadlineExtension(
    input,
    { currentDeadline: event.answerDeadline, firstSlotAt: event.firstSlotAt },
    now,
  );
  if ("error" in result) return result;
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("extend_answer_deadline", {
    p_event_id: eventId,
    p_deadline: result.deadline.toISOString(),
  });
  return finish("extend_answer_deadline", error);
}

/** 成功したら、画面を最新の内容で描き直す。 */
function finish(
  operation: string,
  error: { message: string; code?: string } | null,
): ActionResult {
  if (error) return { error: toUserMessage(operation, error) };
  refresh();
}
