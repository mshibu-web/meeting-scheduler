import "server-only";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/features/auth/queries";
import { toCurrentStatus } from "@/features/events/queries";
import type { EventStatus } from "@/features/events/status";
import { createSessionClient } from "@/lib/supabase/session-client";

// 自分の案件だけに限ることと、削除期限の確認は、DBのRLSで行う。

/** 個別URLの状態。none は未発行（または対象外にして使えない）。 */
export type LinkState = "none" | "undistributed" | "distributed";

export type RosterChild = {
  id: string;
  name: string;
  isExcluded: boolean;
  linkState: LinkState;
  hasResponded: boolean;
  /** 回答した希望時間帯（第1希望から順。未回答なら空） */
  choices: { startsAt: Date; endsAt: Date }[];
};

export type Roster = {
  eventId: string;
  title: string;
  status: EventStatus;
  answerDeadline: Date;
  /** 個人情報を削除する時点 */
  purgeAt: Date;
  /** 案件の案内文（未設定なら null で、初期の案内文を使う） */
  guideTemplate: string | null;
  plannedChildCount: number | null;
  slotCount: number;
  children: RosterChild[];
};

/** 名簿を、登録した順（一括登録では入力した順）に返す。なければ（他の管理者の案件も含む）404にする。 */
export async function getRoster(eventId: string, now: Date): Promise<Roster> {
  await requireAdmin();
  if (!z.uuid().safeParse(eventId).success) notFound();

  const supabase = await createSessionClient();
  const { data: event, error } = await supabase
    .from("events")
    .select(
      `id, title, status, answer_deadline, guide_template, ended_at, auto_end_at, purge_at, planned_child_count, slots(count),
       children(id, name, is_excluded,
         access_links(distributed_at, revoked_at),
         responses(child_id, response_choices(rank, choice_windows(starts_at, ends_at))))`,
    )
    .eq("id", eventId)
    .order("registration_order", { referencedTable: "children" })
    .maybeSingle();
  if (error) throw new Error(`get_roster: ${error.code}`);
  if (!event) notFound();

  return {
    eventId: event.id,
    title: event.title,
    status: toCurrentStatus(event, now),
    answerDeadline: new Date(event.answer_deadline),
    purgeAt: new Date(event.purge_at),
    guideTemplate: event.guide_template,
    plannedChildCount: event.planned_child_count,
    slotCount: event.slots[0].count,
    children: event.children.map((child) => ({
      id: child.id,
      name: child.name,
      isExcluded: child.is_excluded,
      linkState: toLinkState(child.access_links),
      hasResponded: child.responses !== null,
      choices: toChoices(child.responses),
    })),
  };
}

function toLinkState(
  links: { distributed_at: string | null; revoked_at: string | null }[],
): LinkState {
  const active = links.find((link) => link.revoked_at === null);
  if (!active) return "none";
  return active.distributed_at ? "distributed" : "undistributed";
}

/**
 * 回答（園児ごとに1件まで）の希望時間帯を、第1希望から順に並べる。
 * 自動生成の型は配列としているが、DBの一意制約により実際は1件か null で返るため、形を確かめて読む。
 */
const responseSchema = z
  .object({
    response_choices: z.array(
      z.object({
        rank: z.number(),
        choice_windows: z.object({
          starts_at: z.string(),
          ends_at: z.string(),
        }),
      }),
    ),
  })
  .nullable();

function toChoices(response: unknown): RosterChild["choices"] {
  const parsed = responseSchema.parse(response);
  return (parsed?.response_choices ?? [])
    .toSorted((a, b) => a.rank - b.rank)
    .map(({ choice_windows: window }) => ({
      startsAt: new Date(window.starts_at),
      endsAt: new Date(window.ends_at),
    }));
}
