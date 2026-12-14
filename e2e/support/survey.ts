// 保護者の画面のE2Eで使う部品（個別URLの発行・受付開始・保護者のブラウザ）。
import { createHash, randomBytes } from "node:crypto";
import type { Browser, BrowserContext, Page } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../../src/types/database.types";
import { expect } from "./admin-test";
import { createEvent } from "./event-settings";

export const UNAVAILABLE = "このリンクは現在ご利用いただけません。";
export const REOPEN = "配布されたURLをもう一度開いてください";

/** 子ども3人分の枠を持つ案件の設定（2099-01-19 14:00〜15:00、15分＋休憩5分）。 */
const THREE_SLOTS = [
  ["14:00", "14:15"],
  ["14:20", "14:35"],
  ["14:40", "14:55"],
].map(([start, end]) => ({
  starts_at: `2099-01-19T${start}:00+09:00`,
  ends_at: `2099-01-19T${end}:00+09:00`,
}));

export type Admin = SupabaseClient<Database>;

/** 管理者の画面と同じ形のトークンを作り、DBにはハッシュだけを渡して発行する。 */
export async function issueLink(
  admin: Admin,
  eventId: string,
  childId: string,
) {
  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const { error } = await admin.rpc("issue_access_links", {
    p_event_id: eventId,
    p_links: [{ child_id: childId, token_hash: tokenHash }],
  });
  if (error) throw new Error(`URLを発行できません: ${error.code}`);
  return token;
}

/** 園児を登録した案件を作り、園児のIDを名前の順に返す。 */
export async function createEventWithChildren(
  admin: Admin,
  title: string,
  names: string[],
  settings: Parameters<typeof createEvent>[2] = {},
) {
  const eventId = await createEvent(admin, title, {
    slots: THREE_SLOTS,
    ...settings,
  });
  const added = await admin.rpc("add_children", {
    p_event_id: eventId,
    p_names: names,
  });
  if (added.error) throw new Error(`園児を登録できません: ${added.error.code}`);
  const { data, error } = await admin
    .from("children")
    .select("id, name")
    .eq("event_id", eventId);
  if (error) throw new Error(`園児を確認できません: ${error.code}`);
  const childIds = names.map(
    (name) => data.find((child) => child.name === name)?.id ?? "",
  );
  return { eventId, childIds };
}

export async function startCollecting(admin: Admin, eventId: string) {
  const { error } = await admin.rpc("start_collecting", {
    p_event_id: eventId,
  });
  if (error) throw new Error(`受付を開始できません: ${error.code}`);
}

/** 保護者のスマホ（管理者のログインがない、別のブラウザ）を開く。 */
export async function openGuardian(
  browser: Browser,
  { baseURL, viewport, isMobile, hasTouch, userAgent }: GuardianOptions,
) {
  return browser.newContext({
    baseURL,
    viewport,
    isMobile,
    hasTouch,
    userAgent,
  });
}
export type GuardianOptions = {
  baseURL: string | undefined;
  viewport: { width: number; height: number } | null;
  isMobile: boolean;
  hasTouch: boolean;
  userAgent: string | undefined;
};

/** 個別URLを開き、照合の結果の画面まで待つ。 */
export async function openLink(page: Page, token: string) {
  await page.goto(`/s#${token}`);
  await expect(page.getByText("確認しています…")).toHaveCount(0);
}

export const surveyCookies = async (context: BrowserContext) =>
  (await context.cookies()).filter((cookie) => cookie.name === "survey_token");
