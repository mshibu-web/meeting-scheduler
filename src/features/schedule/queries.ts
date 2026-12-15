import "server-only";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/features/auth/queries";
import { toCurrentStatus } from "@/features/events/queries";
import type { EventStatus } from "@/features/events/status";
import { createSessionClient } from "@/lib/supabase/session-client";
import type { ScheduleChild, ScheduleSlot } from "./board";

// 自分の案件だけに限ることと、削除期限の確認は、DBのRLSで行う。

export type Schedule = {
  eventId: string;
  title: string;
  className: string;
  status: EventStatus;
  answerDeadline: Date;
  /** 日程を確定したか（終了した後も変わらない） */
  isConfirmed: boolean;
  /** 個人情報を削除する時点（終了する前は、自動終了した場合の予定） */
  purgeAt: Date;
  /** 変更番号。保存のときに送り、ほかの画面での変更と食い違えばDBが拒否する */
  version: number;
  /** 面談枠（時刻の順。それぞれ1つの希望時間帯に属する） */
  slots: ScheduleSlot[];
  /** 対象の園児（対象外を除く。登録した順） */
  children: ScheduleChild[];
  /** 対象外の園児の数（登録人数と対象人数の違いを示すため） */
  excludedCount: number;
};

/** 日程調整の画面に出す内容。なければ（他の管理者の案件も含む）404にする。 */
export async function getSchedule(
  eventId: string,
  now: Date,
): Promise<Schedule> {
  const { schedule } = await loadSchedule(eventId, now);
  return schedule;
}

/**
 * 日程調整の内容と、抽選シード（自動調整だけに使う。画面には渡さない）。
 * シードは調整開始のときにDBが1回だけ作り、以後は変わらない。
 */
export async function loadSchedule(
  eventId: string,
  now: Date,
): Promise<{ schedule: Schedule; seed: string | null }> {
  await requireAdmin();
  if (!z.uuid().safeParse(eventId).success) notFound();

  const supabase = await createSessionClient();
  const { data: event, error } = await supabase
    .from("events")
    .select(
      `id, title, class_name, status, answer_deadline, ended_at, auto_end_at,
       confirmed_at, purge_at, schedule_version, lottery_seed, slots(id, window_id, starts_at, ends_at),
       children(id, name, is_excluded,
         responses(child_id, response_choices(rank, choice_windows(id, starts_at, ends_at))),
         assignments(slot_id, source, choice_rank))`,
    )
    .eq("id", eventId)
    .order("starts_at", { referencedTable: "slots" })
    .order("registration_order", { referencedTable: "children" })
    .maybeSingle();
  if (error) throw new Error(`get_schedule: ${error.code}`);
  if (!event) notFound();

  return {
    seed: event.lottery_seed,
    schedule: {
      eventId: event.id,
      title: event.title,
      className: event.class_name,
      status: toCurrentStatus(event, now),
      answerDeadline: new Date(event.answer_deadline),
      isConfirmed: event.confirmed_at !== null,
      purgeAt: new Date(event.purge_at),
      version: event.schedule_version,
      slots: event.slots.map((slot) => ({
        id: slot.id,
        windowId: slot.window_id,
        startsAt: new Date(slot.starts_at),
        endsAt: new Date(slot.ends_at),
      })),
      children: event.children
        .filter((child) => !child.is_excluded)
        .map((child) => toScheduleChild(child)),
      excludedCount: event.children.filter((child) => child.is_excluded).length,
    },
  };
}

/**
 * 回答と割り当て（どちらも園児ごとに1件まで）。自動生成の型は配列としているが、
 * DBの一意制約により実際は1件か null で返るため、形を確かめて読む。
 */
const responseSchema = z
  .object({
    response_choices: z.array(
      z.object({
        rank: z.number(),
        choice_windows: z.object({
          id: z.uuid(),
          starts_at: z.string(),
          ends_at: z.string(),
        }),
      }),
    ),
  })
  .nullable();
const assignmentSchema = z
  .object({
    slot_id: z.uuid(),
    source: z.enum(["auto", "manual"]),
    choice_rank: z.number().nullable(),
  })
  .nullable();

function toScheduleChild(child: {
  id: string;
  name: string;
  responses: unknown;
  assignments: unknown;
}): ScheduleChild {
  const response = responseSchema.parse(child.responses);
  const assignment = assignmentSchema.parse(child.assignments);
  return {
    id: child.id,
    name: child.name,
    hasResponded: response !== null,
    choices: (response?.response_choices ?? [])
      .toSorted((a, b) => a.rank - b.rank)
      .map(({ choice_windows: window }) => ({
        id: window.id,
        startsAt: new Date(window.starts_at),
        endsAt: new Date(window.ends_at),
      })),
    assignment: assignment && {
      slotId: assignment.slot_id,
      source: assignment.source,
      choiceRank: assignment.choice_rank,
    },
  };
}
