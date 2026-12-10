import type { Page } from "@playwright/test";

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

/** Next.jsは移動前の画面を隠して保持するため、見えている入力欄だけを探す。 */
export function getField(page: Page, label: string) {
  return page.getByLabel(label).filter({ visible: true });
}

export function getCard(page: Page, title: string) {
  return page
    .getByRole("article")
    .filter({ has: page.getByRole("heading", { name: title, exact: true }) });
}

export async function fillBasicSettings(page: Page, title: string) {
  await getField(page, "面談名").fill(title);
  await getField(page, "クラス名").fill("テスト組");
  await getField(page, "回答締切").fill("2099-01-12T17:00");
}

export async function addDays(page: Page, from: string, to: string) {
  await getField(page, "面談期間の初日").fill(from);
  await getField(page, "面談期間の最終日").fill(to);
  await page.getByRole("button", { name: "実施日を追加" }).click();
}
