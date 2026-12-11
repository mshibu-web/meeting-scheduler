// 操作した結果の表示と、保存していない変更の扱い（文言の条件は feedback.test.ts で確認する）。
import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./support/admin-test";
import {
  fillBasicSettings,
  getCard,
  getField,
  reflectPeriod,
  selectTime,
} from "./support/event-settings";

const getFeedback = (page: Page) => page.getByTestId("feedback");
const getDay = (page: Page, number: number) =>
  page.getByRole("group", { name: new RegExp(`^実施日${number}`) });
const UNSAVED = "まだ保存されていない変更があります";

/** 成功の表示は、面談枠のブルーと見分けられる緑で、チェックアイコンを付ける。 */
async function expectSuccessStyle(message: Locator) {
  await expect(message).toHaveCSS("background-color", "rgb(227, 244, 232)");
  await expect(message).toHaveCSS("color", "rgb(30, 107, 52)");
  await expect(message.locator("svg")).toBeVisible();
}

test.beforeEach(({ isMobile }) => {
  test.skip(isMobile);
});

test("変更した場所の近くに、1つだけ表示し、数秒で消える", async ({ page }) => {
  await page.goto("/admin/new");
  await reflectPeriod(page, "2099-01-19", "2099-01-21");
  const feedback = getFeedback(page);
  const period = page.getByRole("group", {
    name: "面談期間と時間帯",
    exact: true,
  });
  await expect(period.getByTestId("feedback")).toHaveText(
    "画面に反映しました（3日間・27枠）",
  );
  await expectSuccessStyle(feedback);

  // 時刻：その日のカードに移る
  await selectTime(getDay(page, 2), "終了", "16:00");
  await expect(getDay(page, 2).getByTestId("feedback")).toHaveText(
    "画面に反映しました（6枠）",
  );
  await expect(feedback).toHaveCount(1);
  await expect(
    page.getByRole("status").filter({ hasText: "画面に反映しました（6枠）" }),
  ).toHaveCount(1);

  // コピー
  await getDay(page, 2)
    .getByRole("button", { name: "この日の時間を全日にコピー" })
    .click();
  await expect(feedback).toHaveText("画面の全3日に反映しました");

  // 除外時間の追加（未入力の間は出ない）・変更・取り消し
  const day1 = getDay(page, 1);
  await day1.getByRole("button", { name: "除外時間を追加" }).click();
  await expect(feedback).toHaveCount(0);
  await selectTime(day1, "除外時間1の開始", "14:20");
  await expect(feedback).toHaveCount(0);
  await selectTime(day1, "除外時間1の終了", "14:40");
  await expect(day1.getByTestId("feedback")).toContainText("5枠");
  await day1.getByRole("button", { name: "除外時間1を取り消す" }).click();
  await expect(day1.getByTestId("feedback")).toContainText("6枠");

  // 面談時間・準備時間
  await getField(page, "面談時間").fill("25");
  await expect(feedback).toHaveText("画面に反映しました（合計12枠）");
  await getField(page, "準備時間").fill("0");
  await expect(feedback).toHaveText("画面に反映しました（合計12枠）");

  // 外す・戻す
  await getDay(page, 2)
    .getByRole("button", { name: "この日は実施しない" })
    .click();
  await expect(feedback).toHaveText("画面に反映しました（1月20日(火)を除外）");
  await page.getByRole("button", { name: /実施日に戻す/ }).click();
  await expect(period.getByTestId("feedback")).toContainText("3日間");

  await expect(feedback).toHaveCount(0, { timeout: 6000 });
});

test("誤りや未入力のときは表示せず、表示中のものも消す", async ({ page }) => {
  await page.goto("/admin/new");
  await reflectPeriod(page, "2099-01-19", "2099-01-19");
  const feedback = getFeedback(page);
  await expect(feedback).toHaveCount(1);

  await selectTime(getDay(page, 1), "終了", "13:00");
  await expect(feedback).toHaveCount(0);
  await selectTime(getDay(page, 1), "終了", "15:00");
  await expect(feedback).toHaveCount(1);

  await getField(page, "面談時間").fill("7");
  await expect(feedback).toHaveCount(0);
  await page.waitForTimeout(800); // 入力を待ってから出る分も、出ないこと
  await expect(feedback).toHaveCount(0);

  // 期間の誤り
  await reflectPeriod(page, "2099-01-20", "2099-01-19");
  await expect(feedback).toHaveCount(0);
});

test("メッセージが出ても消えても、周りの位置が動かない", async ({ page }) => {
  test.slow(); // 幅ごとに、メッセージが消えるまで待つ
  await page.goto("/admin/new");
  for (const width of [280, 360, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await reflectPeriod(page, "2099-01-19", "2099-01-20");
    const feedback = getFeedback(page);
    const positions = () =>
      page.evaluate(() =>
        [...document.querySelectorAll("main :is(input, select, li, legend)")]
          .filter((el) => el.getClientRects().length > 0)
          .map((el) => Math.round(el.getBoundingClientRect().top + scrollY)),
      );
    const hide = async () => {
      await expect(feedback).toHaveCount(0, { timeout: 6000 });
    };

    // 期間
    await expect(feedback).toBeVisible();
    const withPeriod = await positions();
    await hide();
    expect(await positions(), `${width}px 期間`).toEqual(withPeriod);

    // 1日分（枠数が変わらない変更で、メッセージの有無だけを比べる）
    const end = getDay(page, 1).getByLabel("終了の分", { exact: true });
    await end.selectOption((await end.inputValue()) === "05" ? "00" : "05");
    await expect(feedback).toBeVisible();
    expect(await positions(), `${width}px 1日分`).toEqual(withPeriod);
    await hide();
    expect(await positions()).toEqual(withPeriod);
  }
});

test("画面への反映と、DBへの保存を区別して表示する", async ({ page, mark }) => {
  const title = `${mark} 保存の表示`;
  await page.goto("/admin/new");
  await expect(page.getByText("保存していない変更はありません")).toBeVisible();
  await fillBasicSettings(page, title);
  await reflectPeriod(page, "2099-01-19", "2099-01-19");
  await expect(page.getByText(UNSAVED)).toBeVisible();
  await expect(page.getByText("保存しました")).toHaveCount(0);

  await page.getByRole("button", { name: "保存する" }).click();
  const saved = page.getByText("保存しました");
  await expect(saved).toBeVisible();
  await expectSuccessStyle(saved);
  const card = getCard(page, title);
  await expect(card).toBeVisible();
  const top = (await card.boundingBox())?.y;
  await expect(page).toHaveURL("/admin");
  await expect(saved).toHaveCount(0, { timeout: 6000 });
  expect((await card.boundingBox())?.y).toBe(top);
  await page.reload();
  await expect(card).toBeVisible();
  await expect(saved).toHaveCount(0);

  // 続けて保存しても、毎回表示する
  await card.getByRole("link", { name: "面談設定", exact: true }).click();
  await expect(page.getByText("保存していない変更はありません")).toBeVisible();
  const planned = getField(page, "対象人数");
  await planned.fill("5");
  await expect(page.getByText(UNSAVED)).toBeVisible();
  await planned.fill("3");
  await expect(page.getByText(UNSAVED)).toBeHidden(); // 元に戻した
  await planned.fill("4");
  await page.getByRole("button", { name: "保存する" }).click();
  await expect(saved).toBeVisible();
});

test("保存していない変更があると、移動の前に確認する", async ({ page }) => {
  await page.goto("/admin");
  await page.getByRole("link", { name: "新しい面談案件を作る" }).click();
  const title = getField(page, "面談名");
  const home = page.getByRole("link", { name: "Meeting Scheduler 管理画面" });
  const messages: string[] = [];
  let accept = false;
  page.on("dialog", async (dialog) => {
    messages.push(`${dialog.type()}: ${dialog.message().slice(0, 8)}`);
    await (accept ? dialog.accept() : dialog.dismiss());
  });

  // 変更がなければ確認しない
  await expect(title).toBeEnabled();
  await home.click();
  await expect(page).toHaveURL("/admin");
  expect(messages).toEqual([]);

  // リンク：キャンセルすると、入力したまま残る
  await page.getByRole("link", { name: "新しい面談案件を作る" }).click();
  await title.fill("入力中");
  await home.click();
  expect(messages).toEqual(["confirm: 保存していない変"]);
  await expect(page).toHaveURL("/admin/new");
  await expect(title).toHaveValue("入力中");

  // ログアウト（画面全体の読み込み直し）：ブラウザの確認が出る
  await page.getByRole("button", { name: "ログアウト" }).click();
  await expect.poll(() => messages.length).toBe(2);
  expect(messages[1]).toContain("beforeunload");
  await expect(title).toHaveValue("入力中");

  // ブラウザの「戻る」「進む」では、入力が残る
  await page.goBack();
  await expect(page).toHaveURL("/admin");
  await page.goForward();
  await expect(title).toHaveValue("入力中");

  // 期間が未反映なだけでも確認する
  await title.fill("");
  await getField(page, "面談期間の初日").fill("2099-01-19");
  await home.click();
  expect(messages).toHaveLength(3);

  // 移動を選ぶと、入力は破棄される
  accept = true;
  await home.click();
  await expect(page).toHaveURL("/admin");
  await page.getByRole("link", { name: "新しい面談案件を作る" }).click();
  await expect(getField(page, "面談期間の初日")).toHaveValue("");
});
