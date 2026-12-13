"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/features/auth/queries";
import { MAX_CHILDREN } from "@/features/events/headcount";
import { createAccessToken } from "@/lib/access-token";
import { getAppOrigin } from "@/lib/app-origin";
import { toUserMessage } from "@/lib/db-error";
import { createSessionClient } from "@/lib/supabase/session-client";
import { checkGuideTemplate, DEFAULT_GUIDE_TEMPLATE } from "./guide-text";

/** 発行した個別URL。トークンを含むため、画面に返すだけで、保存もログ出力もしない。 */
export type IssuedLink = { childId: string; url: string };

const INVALID_INPUT = { error: "入力内容を確認してください。" };

const issueSchema = z.object({
  eventId: z.uuid(),
  childIds: z
    .array(z.uuid())
    .min(1)
    .max(MAX_CHILDREN)
    .refine((ids) => new Set(ids).size === ids.length),
});

/**
 * 園児ごとに個別URLを発行する。以前のURLは、DBが同じ処理の中で無効にし、未配布に戻す。
 * 所有者・案件の状態・対象外かどうかは、DB関数が検査する。
 */
export async function issueLinks(
  eventId: string,
  childIds: string[],
): Promise<{ error: string } | { links: IssuedLink[] }> {
  await requireAdmin();
  const parsed = issueSchema.safeParse({ eventId, childIds });
  if (!parsed.success) return INVALID_INPUT;

  const origin = await getAppOrigin();
  const tokens = parsed.data.childIds.map((childId) => ({
    childId,
    ...createAccessToken(),
  }));
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("issue_access_links", {
    p_event_id: parsed.data.eventId,
    p_links: tokens.map(({ childId, tokenHash }) => ({
      child_id: childId,
      token_hash: tokenHash,
    })),
  });
  if (error) return { error: toUserMessage("issue_access_links", error) };

  refresh();
  return {
    links: tokens.map(({ childId, token }) => ({
      childId,
      url: `${origin}/s#${token}`,
    })),
  };
}

/** 保護者に送ったかどうかを記録する。コピーしただけでは記録しない。 */
export async function setLinkDistributed(
  childId: string,
  isDistributed: boolean,
): Promise<{ error: string } | undefined> {
  await requireAdmin();
  if (
    !z.uuid().safeParse(childId).success ||
    typeof isDistributed !== "boolean"
  ) {
    return INVALID_INPUT;
  }
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("set_link_distributed", {
    p_child_id: childId,
    p_is_distributed: isDistributed,
  });
  if (error) return { error: toUserMessage("set_link_distributed", error) };
  refresh();
  return undefined;
}

/**
 * 案件の案内文を保存する。初期の案内文と同じなら、未設定（null）として保存する。
 * 保存するのは差し込み項目を含む文だけで、個別URLは含まない。
 */
export async function saveGuideTemplate(
  eventId: string,
  template: string,
): Promise<{ error: string } | undefined> {
  await requireAdmin();
  if (!z.uuid().safeParse(eventId).success || typeof template !== "string") {
    return INVALID_INPUT;
  }
  const { errors } = checkGuideTemplate(template);
  if (errors.length > 0) return { error: errors.join("") };

  const supabase = await createSessionClient();
  const { error } = await supabase.rpc(
    "set_guide_template",
    template === DEFAULT_GUIDE_TEMPLATE
      ? { p_event_id: eventId }
      : { p_event_id: eventId, p_template: template },
  );
  if (error) return { error: toUserMessage("set_guide_template", error) };
  refresh();
  return undefined;
}
