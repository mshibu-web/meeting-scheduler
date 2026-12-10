import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../src/types/database.types";
import { expect, test } from "./support/admin-test";
import {
  addDays,
  fillBasicSettings,
  getCard,
  getField,
  TEST_SETTINGS,
} from "./support/event-settings";

async function createEvent(client: SupabaseClient<Database>, title: string) {
  const { data, error } = await client.rpc("create_event", {
    p_settings: { ...TEST_SETTINGS, title },
  });
  if (error) throw new Error(`テスト用の案件を作れません: ${error.code}`);
  return data;
}

// 管理画面はPCでの利用を主とする。スマートフォンでは、はみ出しだけを確認する。
test.describe("面談設定", () => {
  test.beforeEach(({ isMobile }) => {
    test.skip(isMobile);
  });

  test("T02〜T05 案件を作り、保存した内容を開いて変更できる", async ({
    page,
    mark,
  }) => {
    const title = `${mark} 個人面談`;
    await page.goto("/admin");
    await page.getByRole("link", { name: "新しい面談案件を作る" }).click();
    await fillBasicSettings(page, title);

    // 2099-01-17（土）〜20（火）のうち、土日を除く2日
    await addDays(page, "2099-01-17", "2099-01-20");
    const days = page.getByRole("group", { name: /^実施日\d/ });
    await expect(days).toHaveCount(2);

    const day1 = days.nth(0);
    await expect(day1.getByLabel("日付")).toHaveValue("2099-01-19");
    await day1.getByLabel("終了", { exact: true }).fill("15:00");
    await expect(page.getByText("面談枠：12個")).toBeVisible(); // 3個＋9個

    await day1.getByRole("button", { name: "除外時間を追加" }).click();
    await day1.getByLabel("除外時間1の開始").fill("14:15");
    await day1.getByLabel("除外時間1の終了").fill("14:30");
    await expect(page.getByText("面談枠：11個")).toBeVisible();
    await day1
      .getByRole("button", { name: "この日の時間を全日にコピー" })
      .click();
    await expect(page.getByText("面談枠：4個")).toBeVisible();

    await days
      .nth(1)
      .getByRole("button", { name: "この日は実施しない" })
      .click();
    await page.getByText("面談枠の時刻を見る").click();
    await expect(page.getByText("14:00、14:30")).toBeVisible();

    await getField(page, "準備時間").fill("0");
    await expect(page.getByText("14:00、14:30、14:45")).toBeVisible();
    await page.getByRole("button", { name: "保存する" }).click();

    await expect(page).toHaveURL("/admin");
    const card = getCard(page, title);
    await expect(card).toContainText("準備中");
    await expect(card).toContainText("2099年1月12日");
    await expect(card).toContainText("17:00");
    await expect(card).toContainText("3個");
    await expect(card).toContainText("0 / 0人");

    // 保存した内容を開き直す
    await card.getByRole("link", { name: "設定を開く" }).click();
    await expect(getField(page, "面談名")).toHaveValue(title);
    await expect(getField(page, "回答締切")).toHaveValue("2099-01-12T17:00");
    await expect(getField(page, "準備時間")).toHaveValue("0");
    await expect(getField(page, "必須回答数")).toHaveValue("3");
    await expect(days).toHaveCount(1);
    await expect(day1.getByLabel("終了", { exact: true })).toHaveValue("15:00");
    await expect(day1.getByLabel("除外時間1の開始")).toHaveValue("14:15");

    await getField(page, "クラス名").fill("テスト別組");
    await page.getByRole("button", { name: "保存する" }).click();
    await expect(getCard(page, title)).toContainText("テスト別組");
  });

  test("画面を開き直すと、保存していない入力は残らない", async ({ page }) => {
    await page.goto("/admin");
    const create = page.getByRole("link", { name: "新しい面談案件を作る" });
    await create.click();
    await getField(page, "面談名").fill("保存していない入力");

    await page
      .getByRole("link", { name: "Meeting Scheduler 管理画面" })
      .click();
    await create.click();
    await expect(getField(page, "面談名")).toHaveValue("");
  });

  test("E02 設定の誤りを表示し、入力を残す", async ({ page, mark }) => {
    const title = `${mark} 誤り`;
    await page.goto("/admin/new");
    await page.getByRole("button", { name: "保存する" }).click();
    await expect(getField(page, "面談名")).toHaveAccessibleDescription(
      /面談名を入力してください/,
    );
    await expect(page.getByText("実施日を追加してください。")).toBeVisible();

    await fillBasicSettings(page, title);
    await addDays(page, "2099-01-20", "2099-01-19");
    await expect(page.getByText("追加できる日がありません")).toBeVisible();

    await addDays(page, "2099-01-19", "2099-01-19");
    const day1 = page.getByRole("group", { name: "実施日1" });
    await day1.getByLabel("終了", { exact: true }).fill("13:00");
    await getField(page, "必須回答数").fill("6");
    await page.getByRole("button", { name: "保存する" }).click();
    await expect(getField(page, "必須回答数")).toHaveAccessibleDescription(
      /1〜5件/,
    );

    await getField(page, "必須回答数").fill("3");
    await page.getByRole("button", { name: "保存する" }).click();
    await expect(
      day1.getByText("終了時刻は、開始時刻より後にしてください。"),
    ).toBeVisible();

    await day1.getByLabel("終了", { exact: true }).fill("17:00");
    await getField(page, "回答締切").fill("2099-01-19T14:00");
    await page.getByRole("button", { name: "保存する" }).click();
    await expect(getField(page, "回答締切")).toHaveAccessibleDescription(
      /最初の面談枠より前/,
    );
    await expect(getField(page, "面談名")).toHaveValue(title);
    await expect(page).toHaveURL("/admin/new");
  });

  test("E17 通信に失敗したら入力を残し、やり直せる", async ({ page, mark }) => {
    const title = `${mark} 通信`;
    await page.goto("/admin/new");
    await fillBasicSettings(page, title);
    await addDays(page, "2099-01-19", "2099-01-19");

    await page.route("**/admin/new", (route) => route.abort());
    await page.getByRole("button", { name: "保存する" }).click();
    await expect(page.getByText("保存できませんでした")).toBeVisible();
    await expect(getField(page, "面談名")).toHaveValue(title);

    await page.unroute("**/admin/new");
    await page.getByRole("button", { name: "保存する" }).click();
    await expect(getCard(page, title)).toBeVisible();
  });

  test("E03 園児より枠が少ないと、一覧と設定画面で警告する", async ({
    page,
    admin,
    mark,
  }) => {
    const title = `${mark} 枠不足`;
    const id = await createEvent(admin.client, title);
    const { error } = await admin.client.rpc("add_children", {
      p_event_id: id,
      p_names: ["テスト園児01", "テスト園児02", "テスト園児03", "テスト園児04"],
    });
    expect(error?.code).toBeUndefined();

    await page.goto("/admin");
    const card = getCard(page, title);
    await expect(card).toContainText("0 / 4人");
    await expect(card).toContainText(
      "面談枠が足りません（園児4人に対して1個）",
    );

    await card.getByRole("link", { name: "設定を開く" }).click();
    await expect(page.getByText("園児4人に対して3個")).toBeVisible();
    await page
      .getByRole("group", { name: "実施日1" })
      .getByLabel("終了", { exact: true })
      .fill("17:00");
    await expect(page.getByText("面談枠が足りません")).toBeHidden();
  });

  for (const path of [
    "/admin/no-such-event/settings",
    "/admin/00000000-0000-4000-8000-000000000000/settings",
  ]) {
    test(`存在しない案件は「見つからない」と案内する: ${path}`, async ({
      page,
    }) => {
      await page.goto(path);
      await expect(
        page.getByRole("heading", { name: "ページが見つかりません" }),
      ).toBeVisible();
    });
  }
});

test.describe("案件の削除（確認ダイアログ）", () => {
  test.beforeEach(({ isMobile }) => {
    test.skip(isMobile);
  });

  test("JavaScriptの準備が終わるまで、操作できない", async ({
    page,
    admin,
    mark,
  }) => {
    const id = await createEvent(admin.client, `${mark} 準備前`);
    let release = () => {};
    const released = new Promise<void>((resolve) => (release = resolve));
    await page.route("**/*.js*", async (route) => {
      await released;
      await route.continue();
    });
    await page.goto(`/admin/${id}/settings`, { waitUntil: "commit" });

    const open = page.getByRole("button", { name: "案件を削除" });
    await expect(open).toBeDisabled();
    await expect(getField(page, "面談名")).toBeDisabled();
    await expect(page.getByRole("button", { name: "保存する" })).toBeDisabled();

    release();
    await expect(getField(page, "面談名")).toBeEnabled();
    await open.click();
    await expect(page.getByRole("dialog")).toBeVisible();
  });

  test("キャンセルとEscで閉じ、削除されない", async ({ page, admin, mark }) => {
    const title = `${mark} 取り消し`;
    await page.goto(
      `/admin/${await createEvent(admin.client, title)}/settings`,
    );
    const open = page.getByRole("button", { name: "案件を削除" });
    const dialog = page.getByRole("dialog");

    await open.click();
    await dialog.getByRole("button", { name: "キャンセル" }).click();
    await expect(dialog).toBeHidden();

    await open.click();
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();

    await page.goto("/admin");
    await expect(getCard(page, title)).toBeVisible();
  });

  test("処理中は閉じず、二重に実行されない。成功すると一覧へ移動する", async ({
    page,
    admin,
    mark,
  }) => {
    const title = `${mark} 処理中`;
    await page.goto(
      `/admin/${await createEvent(admin.client, title)}/settings`,
    );
    let posts = 0;
    let release = () => {};
    const released = new Promise<void>((resolve) => (release = resolve));
    await page.route("**/settings", async (route) => {
      if (route.request().method() === "POST") {
        posts += 1;
        await released;
      }
      await route.continue();
    });

    await page.getByRole("button", { name: "案件を削除" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "削除する" }).click();
    await expect(
      dialog.getByRole("button", { name: "削除中…" }),
    ).toBeDisabled();
    await expect(
      dialog.getByRole("button", { name: "キャンセル" }),
    ).toBeDisabled();
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeVisible();

    release();
    await expect(page).toHaveURL("/admin");
    await expect(
      page.getByRole("heading", { name: "ダッシュボード" }),
    ).toBeVisible();
    await expect(getCard(page, title)).toHaveCount(0);
    expect(posts).toBe(1);
  });

  test("失敗の理由を表示し、開き直すと消える", async ({
    page,
    admin,
    mark,
  }) => {
    const id = await createEvent(admin.client, `${mark} 失敗`);
    await page.goto(`/admin/${id}/settings`);
    // 別の画面で、先に削除された状態にする
    await admin.client.rpc("delete_event", { p_event_id: id });

    const open = page.getByRole("button", { name: "案件を削除" });
    const dialog = page.getByRole("dialog");
    await open.click();
    await dialog.getByRole("button", { name: "削除する" }).click();
    await expect(dialog.getByRole("alert")).toContainText(
      "案件が見つかりません",
    );

    await dialog.getByRole("button", { name: "キャンセル" }).click();
    await open.click();
    await expect(dialog.getByRole("alert")).toHaveCount(0);
  });

  test("通信に失敗したら共通の文言だけを表示し、再試行で成功する", async ({
    page,
    admin,
    mark,
  }) => {
    const title = `${mark} 再試行`;
    await page.goto(
      `/admin/${await createEvent(admin.client, title)}/settings`,
    );
    await page.route("**/settings", (route) => route.abort());
    await page.getByRole("button", { name: "案件を削除" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "削除する" }).click();
    await expect(dialog.getByRole("alert")).toHaveText(
      "⚠ 処理を完了できませんでした。通信状況を確認して、もう一度お試しください。",
    );

    await page.unroute("**/settings");
    await dialog.getByRole("button", { name: "もう一度試す" }).click();
    await expect(page).toHaveURL("/admin");
    await expect(getCard(page, title)).toHaveCount(0);
  });
});

test("管理画面が横にはみ出さない", async ({ page, admin, mark }) => {
  const title = `${mark} ${"長い名前".repeat(12)}`;
  const id = await createEvent(admin.client, title);
  for (const path of ["/admin", "/admin/new", `/admin/${id}/settings`]) {
    await page.goto(path);
    await expect(page.locator("main h1")).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
});
