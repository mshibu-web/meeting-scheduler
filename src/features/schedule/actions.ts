"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { ALGORITHM_VERSION, solveSchedule } from "@/domain/scheduling/solve";
import { requireAdmin } from "@/features/auth/queries";
import { toUserMessage } from "@/lib/db-error";
import { createSessionClient } from "@/lib/supabase/session-client";
import { planMove, toPreferences } from "./board";
import { loadSchedule } from "./queries";

/** 失敗したときに画面に表示する文。成功したら undefined。 */
export type ScheduleResult = { error: string } | undefined;

const INVALID_INPUT = {
  error: "入力内容を確認してください。画面を更新してください。",
};
const AGREEMENT_REQUIRED = {
  error: "希望外の日時にするには、保護者と合意済みであることの確認が必要です。",
};
const idSchema = z.uuid();
const versionSchema = z.number().int().nonnegative();

/**
 * 日程調整を始め、続けて1回目の自動調整を行う。
 * 抽選シードは調整開始のときにDBが1回だけ作る。自動調整だけが失敗した場合は、
 * 画面の「自動調整をやり直す」でやり直せる（割り当てのない調整中の状態になる）。
 */
export async function startAdjusting(eventId: string): Promise<ScheduleResult> {
  await requireAdmin();
  if (!idSchema.safeParse(eventId).success) return INVALID_INPUT;
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("start_adjusting", {
    p_event_id: eventId,
  });
  if (error) return finish("start_adjusting", error);

  const { schedule } = await loadSchedule(eventId, new Date());
  const result = await runAutoSchedule(eventId, schedule.version);
  // 自動調整だけが失敗しても、調整中の画面に切り替えて、やり直せるようにする。
  if (result) refresh();
  return result;
}

/**
 * 自動調整を行い、結果を保存する（手動の変更も含めて置き換える）。
 * 計算はこのサーバーで行い、希望した枠だけを割り当てる（未回答の園児と希望外には割り当てない）。
 * 見ていた画面の変更番号と違えば、DBが保存を拒否する。
 */
export async function runAutoSchedule(
  eventId: string,
  expectedVersion: number,
): Promise<ScheduleResult> {
  await requireAdmin();
  if (
    !idSchema.safeParse(eventId).success ||
    !versionSchema.safeParse(expectedVersion).success
  ) {
    return INVALID_INPUT;
  }
  const { schedule, seed } = await loadSchedule(eventId, new Date());
  // 締切前などで調整中でなければ、DB関数が状態の誤りとして拒否する。
  const result =
    schedule.status === "adjusting" && seed
      ? solveSchedule(toPreferences(schedule.children, schedule.slots), seed)
      : { assignments: [] };

  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("save_auto_schedule", {
    p_event_id: eventId,
    p_expected_version: expectedVersion,
    p_assignments: result.assignments.map(({ childId, slotId }) => ({
      child_id: childId,
      slot_id: slotId,
    })),
    p_algorithm_version: ALGORITHM_VERSION,
  });
  return finish("save_auto_schedule", error);
}

/**
 * 園児を別の枠へ移す（toSlotId が null なら割り当てを外す）。移る先に別の園児がいれば入れ替える。
 * 変わる内容は、画面から送られた内容ではなく、最新の割り当てからここで求める。
 * 希望外になる園児がいれば、保護者との合意の確認（isAgreed）が必要（DBでも確かめる）。
 */
export async function moveChild(
  eventId: string,
  expectedVersion: number,
  childId: string,
  toSlotId: string | null,
  isAgreed: boolean,
): Promise<ScheduleResult> {
  await requireAdmin();
  const input = z.object({
    eventId: idSchema,
    expectedVersion: versionSchema,
    childId: idSchema,
    toSlotId: idSchema.nullable(),
    isAgreed: z.boolean(),
  });
  if (
    !input.safeParse({ eventId, expectedVersion, childId, toSlotId, isAgreed })
      .success
  ) {
    return INVALID_INPUT;
  }
  const { schedule } = await loadSchedule(eventId, new Date());
  if (schedule.version !== expectedVersion) {
    return finish("save_manual_assignments", { message: "schedule_changed" });
  }
  const moves = planMove(schedule.children, schedule.slots, childId, toSlotId);
  if (!moves) return INVALID_INPUT;
  if (moves.some((move) => move.isOffPreference) && !isAgreed) {
    return AGREEMENT_REQUIRED;
  }

  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("save_manual_assignments", {
    p_event_id: eventId,
    p_expected_version: expectedVersion,
    p_changes: moves.map((move) => ({
      child_id: move.childId,
      slot_id: move.toSlotId,
      // 合意の確認は、希望外になる園児にだけ付ける。
      is_agreed: move.isOffPreference && isAgreed,
    })),
  });
  return finish("save_manual_assignments", error);
}

/** 日程を確定する。対象の園児全員に割り当てがなければ、DB関数が拒否する。 */
export async function confirmSchedule(
  eventId: string,
  expectedVersion: number,
): Promise<ScheduleResult> {
  await requireAdmin();
  if (
    !idSchema.safeParse(eventId).success ||
    !versionSchema.safeParse(expectedVersion).success
  ) {
    return INVALID_INPUT;
  }
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("confirm_schedule", {
    p_event_id: eventId,
    p_expected_version: expectedVersion,
  });
  return finish("confirm_schedule", error);
}

/**
 * 成功したら画面を最新の内容で描き直す。ほかの画面で変更されていた場合も、
 * 最新の内容を見てから操作し直せるよう描き直す。
 */
function finish(
  operation: string,
  error: { message: string; code?: string } | null,
): ScheduleResult {
  if (error && error.message !== "schedule_changed") {
    return { error: toUserMessage(operation, error) };
  }
  refresh();
  return error ? { error: toUserMessage(operation, error) } : undefined;
}
