import "server-only";
import { notFound } from "next/navigation";
import { z } from "zod";
import { toJstDateTime } from "@/domain/datetime/jst";
import { requireAdmin } from "@/features/auth/queries";
import { createSessionClient } from "@/lib/supabase/session-client";
import type { EventSettingsInput } from "./schema";
import { EVENT_STATUSES, getCurrentStatus, type EventStatus } from "./status";

// 自分の案件だけに限ることと、削除期限の確認は、DBのRLSで行う。

const statusSchema = z.enum(EVENT_STATUSES);

export type EventSummary = {
  id: string;
  title: string;
  className: string;
  status: EventStatus;
  answerDeadline: Date;
  autoEndAt: Date;
  /** 個人情報を削除する時点 */
  purgeAt: Date;
  slotCount: number;
  /** 予定している対象人数（未設定なら null） */
  plannedChildCount: number | null;
  /** 対象外を除いた園児の数 */
  childCount: number;
  responseCount: number;
};

/** 面談案件の一覧を、新しい順に返す。 */
export async function listEvents(now: Date): Promise<EventSummary[]> {
  await requireAdmin();
  const supabase = await createSessionClient();
  const { data, error } = await supabase
    .from("events")
    .select(
      `id, title, class_name, status, answer_deadline, ended_at, auto_end_at,
       purge_at, planned_child_count, slots(count), children(is_excluded, responses(child_id))`,
    )
    .order("created_at", { ascending: false });
  if (error) throw new Error(`list_events: ${error.code}`);

  return data.map((event) => {
    const children = event.children.filter((child) => !child.is_excluded);
    return {
      id: event.id,
      title: event.title,
      className: event.class_name,
      status: toCurrentStatus(event, now),
      answerDeadline: new Date(event.answer_deadline),
      autoEndAt: new Date(event.auto_end_at),
      purgeAt: new Date(event.purge_at),
      slotCount: event.slots[0].count,
      plannedChildCount: event.planned_child_count,
      childCount: children.length,
      responseCount: children.filter((child) => child.responses).length,
    };
  });
}

export type EventDetail = {
  id: string;
  status: EventStatus;
  childCount: number;
  /** 保存済みの面談枠の数 */
  slotCount: number;
  /** 最初の面談枠の開始（回答締切の延長の上限）。枠がなければ null */
  firstSlotAt: Date | null;
  /** 保存済みの回答締切（受付開始の判定に使う） */
  answerDeadline: Date;
  requiredChoices: number;
  settings: EventSettingsInput;
};

/** 面談案件の設定を返す。なければ（他の管理者の案件も含む）404にする。 */
export async function getEvent(id: string, now: Date): Promise<EventDetail> {
  await requireAdmin();
  if (!z.uuid().safeParse(id).success) notFound();

  const supabase = await createSessionClient();
  const { data: event, error } = await supabase
    .from("events")
    .select(
      `id, title, class_name, status, answer_deadline, ended_at, auto_end_at,
       planned_child_count, meeting_minutes, buffer_minutes, choice_window_minutes, max_choices,
       required_choices, children(is_excluded), slots(starts_at),
       event_days(date, start_time, end_time, event_breaks(start_time, end_time))`,
    )
    .eq("id", id)
    .order("starts_at", { referencedTable: "slots" })
    .order("date", { referencedTable: "event_days" })
    .order("start_time", { referencedTable: "event_days.event_breaks" })
    .maybeSingle();
  if (error) throw new Error(`get_event: ${error.code}`);
  if (!event) notFound();

  return {
    id: event.id,
    status: toCurrentStatus(event, now),
    childCount: event.children.filter((child) => !child.is_excluded).length,
    slotCount: event.slots.length,
    firstSlotAt: event.slots[0] ? new Date(event.slots[0].starts_at) : null,
    answerDeadline: new Date(event.answer_deadline),
    requiredChoices: event.required_choices,
    settings: {
      title: event.title,
      className: event.class_name,
      // 予定人数の項目ができる前の案件では、未設定になっている。
      plannedChildCount: event.planned_child_count?.toString() ?? "",
      answerDeadline: toJstDateTime(new Date(event.answer_deadline)),
      meetingMinutes: String(event.meeting_minutes),
      bufferMinutes: String(event.buffer_minutes),
      windowMinutes: String(event.choice_window_minutes),
      maxChoices: String(event.max_choices),
      requiredChoices: String(event.required_choices),
      days: event.event_days.map((day) => ({
        date: day.date,
        ...toTimeRange(day),
        breaks: day.event_breaks.map(toTimeRange),
      })),
    },
  };
}

export function toCurrentStatus(
  event: { status: string; ended_at: string | null; auto_end_at: string },
  now: Date,
): EventStatus {
  return getCurrentStatus(
    {
      status: statusSchema.parse(event.status),
      endedAt: event.ended_at ? new Date(event.ended_at) : null,
      autoEndAt: new Date(event.auto_end_at),
    },
    now,
  );
}

/** DBの "14:00:00" を、入力欄の "14:00" の形にする。 */
function toTimeRange(range: { start_time: string; end_time: string }) {
  return {
    startTime: range.start_time.slice(0, 5),
    endTime: range.end_time.slice(0, 5),
  };
}
