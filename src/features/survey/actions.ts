"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { hashAccessToken } from "@/lib/access-token";
import { createServiceClient } from "@/lib/supabase/service-client";
import { parseWindowIds } from "./choices";
import { REOPEN_TITLE, UNAVAILABLE_TITLE } from "./messages";
import {
  CLOSED_MESSAGE,
  INVALID_CHOICES_MESSAGE,
  toSubmitError,
} from "./submit-errors";
import { findSurvey } from "./queries";
import { SURVEY_COOKIE_NAME } from "./survey-cookie";

/**
 * 希望時間帯の回答を保存する（前の回答があれば、まるごと置き換える）。
 * 園児は Cookie のトークンで決め、画面のリンクIDと一致するときだけ受け付ける。
 * 件数・重複・時間帯・締切は、ここで確かめたうえで、DB関数が案件の行をロックして確かめ直す。
 */
export async function submitResponse(
  linkId: string,
  windowIds: string[],
): Promise<{ error: string } | undefined> {
  const token = (await cookies()).get(SURVEY_COOKIE_NAME)?.value;
  if (!token) return { error: `${REOPEN_TITLE}。` };
  const survey = await findSurvey(token);
  if (!survey || survey.linkId !== linkId) {
    // 画面を更新して、共通の文言の画面にする。
    refresh();
    return { error: UNAVAILABLE_TITLE };
  }
  if (survey.view !== "open") {
    refresh();
    return { error: CLOSED_MESSAGE };
  }

  const validWindowIds = parseWindowIds(windowIds, {
    selectableWindowIds: survey.windows.map((window) => window.id),
    requiredChoices: survey.requiredChoices,
    maxChoices: survey.maxChoices,
  });
  if (!validWindowIds) return { error: INVALID_CHOICES_MESSAGE };

  const { error } = await createServiceClient().rpc("submit_response", {
    p_token_hash: hashAccessToken(token),
    p_window_ids: validWindowIds,
  });
  if (error) {
    const { message, isKnown, shouldRefresh } = toSubmitError(error.message);
    // 値は出さず、処理名とエラーコードだけを記録する。
    console.error(
      "submit_response:",
      isKnown ? error.message : (error.code ?? "unknown"),
    );
    if (shouldRefresh) refresh();
    return { error: message };
  }
  refresh();
  return undefined;
}
