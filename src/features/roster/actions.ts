"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/features/auth/queries";
import { toUserMessage } from "@/lib/db-error";
import { createSessionClient } from "@/lib/supabase/session-client";
import {
  MAX_NAME_LENGTH,
  canRegister,
  isValidNameLength,
  normalizeLine,
  parseNames,
} from "./names";

/** 失敗したときに画面に表示する文。成功したら undefined。 */
export type RosterResult = { error: string } | undefined;

const INVALID_INPUT = { error: "入力内容を確認してください。" };
const idSchema = z.uuid();
const nameSchema = z
  .string()
  .transform(normalizeLine)
  .refine(isValidNameLength);

/** 1行に1人の名前を、まとめて登録する。人数の上限はDBで検査する。 */
export async function addChildren(
  eventId: string,
  text: string,
): Promise<RosterResult> {
  await requireAdmin();
  if (!idSchema.safeParse(eventId).success || typeof text !== "string") {
    return INVALID_INPUT;
  }
  const parsed = parseNames(text, []);
  if (!canRegister(parsed)) return INVALID_INPUT;

  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("add_children", {
    p_event_id: eventId,
    p_names: parsed.names,
  });
  return finish("add_children", error);
}

export async function renameChild(
  childId: string,
  name: string,
): Promise<RosterResult> {
  await requireAdmin();
  const input = z.object({ childId: idSchema, name: nameSchema });
  const parsed = input.safeParse({ childId, name });
  if (!parsed.success) {
    return { error: `名前は1〜${MAX_NAME_LENGTH}文字で入力してください。` };
  }
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("rename_child", {
    p_child_id: parsed.data.childId,
    p_name: parsed.data.name,
  });
  return finish("rename_child", error);
}

export async function deleteChild(childId: string): Promise<RosterResult> {
  await requireAdmin();
  if (!idSchema.safeParse(childId).success) return INVALID_INPUT;
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("delete_child", { p_child_id: childId });
  return finish("delete_child", error);
}

export async function setChildExcluded(
  childId: string,
  isExcluded: boolean,
): Promise<RosterResult> {
  await requireAdmin();
  if (!idSchema.safeParse(childId).success || typeof isExcluded !== "boolean") {
    return INVALID_INPUT;
  }
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("set_child_excluded", {
    p_child_id: childId,
    p_is_excluded: isExcluded,
  });
  return finish("set_child_excluded", error);
}

/** 成功したら画面を最新の名簿で描き直す。 */
function finish(
  operation: string,
  error: { message: string; code?: string } | null,
): RosterResult {
  if (error) return { error: toUserMessage(operation, error) };
  refresh();
  return undefined;
}
