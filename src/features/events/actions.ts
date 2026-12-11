"use server";

import { redirect } from "next/navigation";
import { requireAdmin } from "@/features/auth/queries";
import { toUserMessage } from "@/lib/db-error";
import { createSessionClient } from "@/lib/supabase/session-client";
import type { Json } from "@/types/database.types";
import type { EventSettingsInput } from "./schema";
import {
  validateEventSettings,
  type SettingsErrors,
  type ValidEventSettings,
} from "./validate-settings";

/** 保存できなかった場合の結果。保存できたら一覧へ移動するため、値は返らない。 */
export type SaveFailure = { errors?: SettingsErrors; formError?: string };

export async function createEvent(
  input: EventSettingsInput,
): Promise<SaveFailure> {
  await requireAdmin();
  const result = validateEventSettings(input, new Date());
  if ("errors" in result) return result;

  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("create_event", {
    p_settings: toDbSettings(result),
  });
  if (error) return { formError: toUserMessage("create_event", error) };
  redirectToSavedList();
}

export async function updateEvent(
  eventId: string,
  input: EventSettingsInput,
): Promise<SaveFailure> {
  await requireAdmin();
  const result = validateEventSettings(input, new Date());
  if ("errors" in result) return result;

  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("update_event_settings", {
    p_event_id: eventId,
    p_settings: toDbSettings(result),
  });
  if (error)
    return { formError: toUserMessage("update_event_settings", error) };
  redirectToSavedList();
}

export async function deleteEvent(eventId: string): Promise<{ error: string }> {
  await requireAdmin();
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("delete_event", { p_event_id: eventId });
  if (error) return { error: toUserMessage("delete_event", error) };
  redirect("/admin");
}

/** 一覧へ移動し、「保存しました」と表示する。値は、続けて保存しても毎回表示するための印。 */
function redirectToSavedList(): never {
  redirect(`/admin?saved=${Date.now()}`);
}

/** DB関数（private.save_event_settings）が受け取る形にする。 */
function toDbSettings({
  settings,
  answerDeadline,
  slots,
}: ValidEventSettings): Json {
  return {
    title: settings.title,
    class_name: settings.className,
    planned_child_count: settings.plannedChildCount,
    answer_deadline: answerDeadline.toISOString(),
    meeting_minutes: settings.meetingMinutes,
    buffer_minutes: settings.bufferMinutes,
    max_choices: settings.maxChoices,
    required_choices: settings.requiredChoices,
    days: settings.days.map(({ date, startTime, endTime, breaks }) => ({
      date,
      start_time: startTime,
      end_time: endTime,
      breaks: breaks.map((range) => ({
        start_time: range.startTime,
        end_time: range.endTime,
      })),
    })),
    slots: slots.map(({ startsAt, endsAt }) => ({
      starts_at: startsAt.toISOString(),
      ends_at: endsAt.toISOString(),
    })),
  };
}
