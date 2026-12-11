import type { Locator, Page } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../../src/types/database.types";

/** 2099年の架空の日程。2099-01-19は月曜日。 */
export const TEST_SETTINGS = {
  class_name: "テスト組",
  answer_deadline: "2099-01-12T17:00:00+09:00",
  meeting_minutes: 15,
  buffer_minutes: 5,
  max_choices: 2,
  required_choices: 1,
  days: [
    { date: "2099-01-19", start_time: "14:00", end_time: "15:00", breaks: [] },
  ],
  slots: [
    {
      starts_at: "2099-01-19T14:00:00+09:00",
      ends_at: "2099-01-19T14:15:00+09:00",
    },
  ],
};

/** テスト用の案件をDB関数で作り、IDを返す。title には印（mark）を付ける。 */
export async function createEvent(
  client: SupabaseClient<Database>,
  title: string,
  settings: Partial<typeof TEST_SETTINGS> & {
    planned_child_count?: number;
  } = {},
) {
  const { data, error } = await client.rpc("create_event", {
    p_settings: { ...TEST_SETTINGS, ...settings, title },
  });
  if (error) throw new Error(`テスト用の案件を作れません: ${error.code}`);
  return data;
}

/** Next.jsは移動前の画面を隠して保持するため、見えている入力欄だけを探す。 */
export function getField(page: Page, label: string) {
  return page
    .getByLabel(label)
    .and(page.locator("input, select"))
    .filter({ visible: true });
}

export function getCard(page: Page, title: string) {
  return page
    .getByRole("article")
    .filter({ has: page.getByRole("heading", { name: title, exact: true }) });
}

export async function fillBasicSettings(page: Page, title: string) {
  await getField(page, "面談名").fill(title);
  await getField(page, "クラス名").fill("テスト組");
  await getField(page, "対象人数").fill("3");
  await getField(page, "回答締切の日付").fill("2099-01-12");
  await selectTime(page, "回答締切の時刻", "17:00");
}

/** 時刻の「時」と「分」を選ぶ。label は「開始」「除外時間1の終了」など。 */
export async function selectTime(
  scope: Page | Locator,
  label: string,
  time: string,
) {
  const [hour, minute] = time.split(":");
  const select = (unit: string) =>
    scope
      .getByLabel(`${label}の${unit}`, { exact: true })
      .filter({ visible: true });
  await select("時").selectOption(hour);
  // 同じ値を選び直すことは、実際の操作では起こらない。
  if ((await select("分").inputValue()) !== minute) {
    await select("分").selectOption(minute);
  }
}

/** 1日分の面談枠と除外時間の表示を、並び順に返す。 */
export function getTimeline(day: Locator) {
  return day.getByRole("list", { name: "面談枠の開始時刻" }).locator("li");
}

/** 面談枠の数などを表示する「まとめ」。 */
export function getSummary(page: Page) {
  return page.getByRole("region", { name: "まとめ" });
}

/** 面談期間を入力し、実施日に反映する。 */
export async function reflectPeriod(page: Page, from: string, to: string) {
  await getField(page, "面談期間の初日").fill(from);
  await getField(page, "面談期間の最終日").fill(to);
  await page.getByRole("button", { name: "実施日を反映" }).click();
}
