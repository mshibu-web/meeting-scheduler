import type { Page } from "@playwright/test";
import { expect, test } from "./support/admin-test";
import { createEvent, getField } from "./support/event-settings";
import { chooseRowAction } from "./support/roster-table";
import {
  createEventWithChildren,
  issueLink,
  openLink,
  startCollecting,
} from "./support/survey";

// 管理者の各画面の「面談案件一覧に戻る」リンクと、未保存の変更の確認。
// 確定後の日程表（印刷）は schedule.spec.ts で確かめる。

const getBackLink = (page: Page) =>
  page.getByRole("link", { name: "面談案件一覧に戻る", exact: true });

const expectEventList = async (page: Page) => {
  await expect(page).toHaveURL("/admin");
  await expect(
    page.getByRole("heading", { name: "面談案件一覧", level: 1 }),
  ).toBeVisible();
};

/** 確認の画面が出た回数を数え、answer のとおりに答える。 */
function answerDialogs(page: Page) {
  const state = { messages: [] as string[], accept: false };
  page.on("dialog", async (dialog) => {
    state.messages.push(dialog.message());
    await (state.accept ? dialog.accept() : dialog.dismiss());
  });
  return state;
}

test("管理者の各画面の左上から、確認なしで一覧に戻れる", async ({
  page,
  admin,
  mark,
}) => {
  const id = await createEvent(admin.client, `${mark} 戻る`);
  const dialogs = answerDialogs(page);

  for (const path of [
    "/admin/new",
    `/admin/${id}/settings`,
    `/admin/${id}/responses`,
    `/admin/${id}/schedule`,
    `/admin/${id}/print`,
  ]) {
    await page.goto(path);
    const link = getBackLink(page);
    await expect(link).toHaveCount(1);

    // 見出しより上の、本文の左端にある。スマホでも押しやすい高さにする。
    const heading = page.getByRole("heading", { level: 1 });
    const [linkBox, headingBox] = await Promise.all([
      link.boundingBox(),
      heading.boundingBox(),
    ]);
    expect(linkBox!.y + linkBox!.height).toBeLessThanOrEqual(headingBox!.y);
    expect(Math.abs(linkBox!.x - headingBox!.x)).toBeLessThanOrEqual(1);
    expect(linkBox!.height).toBeGreaterThanOrEqual(44);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflow).toBe(false);

    await link.click();
    await expectEventList(page);
  }
  expect(dialogs.messages).toEqual([]);
});

test("一覧・ログイン・トップ・保護者の画面には出さない", async ({
  page,
  browser,
  baseURL,
  admin,
  mark,
}) => {
  await page.goto("/admin");
  await expectEventList(page);
  await expect(getBackLink(page)).toHaveCount(0);

  const { eventId, childIds } = await createEventWithChildren(
    admin.client,
    `${mark} 保護者`,
    ["山田 花子"],
  );
  const token = await issueLink(admin.client, eventId, childIds[0]!);
  await startCollecting(admin.client, eventId);
  const guest = await browser.newContext({ baseURL });
  const guestPage = await guest.newPage();
  for (const path of ["/", "/login"]) {
    await guestPage.goto(path);
    await expect(guestPage.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(getBackLink(guestPage)).toHaveCount(0);
  }
  await openLink(guestPage, token);
  await expect(guestPage.getByRole("main")).toContainText("山田 花子");
  await expect(getBackLink(guestPage)).toHaveCount(0);
  await guest.close();
});

test("印刷のときは表示しない", async ({ page, admin, mark }) => {
  const id = await createEvent(admin.client, `${mark} 印刷`);
  await page.goto(`/admin/${id}/print`);
  await expect(getBackLink(page)).toBeVisible();
  await page.emulateMedia({ media: "print" });
  await expect(getBackLink(page)).toBeHidden();
});

for (const { label, path } of [
  { label: "新しい面談案件", path: () => "/admin/new" },
  { label: "面談設定", path: (id: string) => `/admin/${id}/settings` },
]) {
  test(`${label}：未保存の変更があれば、戻る前に確認する`, async ({
    page,
    admin,
    mark,
  }) => {
    const id = await createEvent(admin.client, `${mark} 未保存`);
    const url = path(id);
    const dialogs = answerDialogs(page);
    await page.goto(url);
    const title = getField(page, "面談名");
    await expect(title).toBeEnabled();
    await title.fill("入力中");

    await getBackLink(page).click();
    expect(dialogs.messages).toHaveLength(1);
    expect(dialogs.messages[0]).toContain("保存していない変更があります");
    await expect(page).toHaveURL(url);
    await expect(title).toHaveValue("入力中");

    dialogs.accept = true;
    await getBackLink(page).click();
    await expectEventList(page);
    expect(dialogs.messages).toHaveLength(2);
  });
}

test.describe("登録済みの園児名の修正", () => {
  const getInput = (page: Page, name: string) =>
    page.getByLabel(`「${name}」の新しい名前`);

  test("変更があるときだけ、移動の前に確認する", async ({
    page,
    admin,
    mark,
  }) => {
    const { eventId } = await createEventWithChildren(
      admin.client,
      `${mark} 名前`,
      ["山田 花子", "佐藤 太郎"],
    );
    const url = `/admin/${eventId}/responses`;
    const dialogs = answerDialogs(page);
    await page.goto(url);

    // 2人を同時に修正し、1人を取り消しても、残りの変更を確認する。
    await chooseRowAction(page, "「山田 花子」の名前を修正");
    await getInput(page, "山田 花子").fill("山田 華子");
    await chooseRowAction(page, "「佐藤 太郎」の名前を修正");
    await getInput(page, "佐藤 太郎").fill("佐藤 次郎");
    await getInput(page, "佐藤 太郎").press("Escape");

    await getBackLink(page).click();
    expect(dialogs.messages).toHaveLength(1);
    expect(dialogs.messages[0]).toContain("保存していない変更があります");
    await expect(page).toHaveURL(url);
    await expect(getInput(page, "山田 花子")).toHaveValue("山田 華子");

    // ほかのリンク（タブ）でも確認する。
    await page.getByRole("link", { name: "面談設定", exact: true }).click();
    expect(dialogs.messages).toHaveLength(2);
    await expect(page).toHaveURL(url);

    // 元の名前に戻せば、修正の欄を開いたままでも確認しない。
    await getInput(page, "山田 花子").fill("山田 花子");
    await getBackLink(page).click();
    await expectEventList(page);
    expect(dialogs.messages).toHaveLength(2);
  });

  test("保存した後は確認しない。移動を選ぶと、変更は保存されない", async ({
    page,
    admin,
    mark,
  }) => {
    const { eventId } = await createEventWithChildren(
      admin.client,
      `${mark} 保存後`,
      ["山田 花子"],
    );
    const url = `/admin/${eventId}/responses`;
    const dialogs = answerDialogs(page);
    await page.goto(url);
    await chooseRowAction(page, "「山田 花子」の名前を修正");
    await getInput(page, "山田 花子").fill("山田 華子");
    await page.getByRole("button", { name: "保存", exact: true }).click();
    await expect(page.getByText("名前を修正しました").first()).toBeVisible();
    await getBackLink(page).click();
    await expectEventList(page);
    expect(dialogs.messages).toEqual([]);

    await page.goto(url);
    await chooseRowAction(page, "「山田 華子」の名前を修正");
    await getInput(page, "山田 華子").fill("捨てる名前");
    dialogs.accept = true;
    await getBackLink(page).click();
    await expectEventList(page);
    expect(dialogs.messages).toHaveLength(1);
    await page.goto(url);
    await expect(page.getByTestId("child-name")).toHaveText("山田 華子");
  });

  test("絞り込みで修正中の行が消えるときは、先に確認する", async ({
    page,
    admin,
    mark,
  }) => {
    const { eventId, childIds } = await createEventWithChildren(
      admin.client,
      `${mark} 絞り込み`,
      ["山田 花子", "佐藤 太郎"],
    );
    await issueLink(admin.client, eventId, childIds[0]!);
    const { error } = await admin.client.rpc("set_link_distributed", {
      p_child_id: childIds[0]!,
      p_is_distributed: true,
    });
    expect(error).toBeNull();
    await startCollecting(admin.client, eventId);
    const dialogs = answerDialogs(page);
    await page.goto(`/admin/${eventId}/responses`);

    const filters = page.getByRole("group", { name: "回答の状況で絞り込む" });
    const all = filters.getByRole("radio", { name: "すべて" });
    const answered = filters.getByRole("radio", { name: "回答済み" });
    const undistributed = page.getByRole("checkbox", { name: /未配布だけ/ });
    const choose = (name: string) =>
      filters.getByText(name, { exact: true }).click();

    // 変更がなければ、修正の欄を開いていても確認しない。
    await chooseRowAction(page, "「山田 花子」の名前を修正");
    await choose("回答済み");
    await expect(answered).toBeChecked();
    await choose("すべて");
    expect(dialogs.messages).toEqual([]);

    await chooseRowAction(page, "「山田 花子」の名前を修正");
    const input = getInput(page, "山田 花子");
    await input.fill("山田 華子");

    // 修正中の行が残る絞り込みでは、変更は失われないため確認しない。
    await choose("未回答");
    await expect(input).toHaveValue("山田 華子");
    await choose("すべて");
    expect(dialogs.messages).toEqual([]);

    // 行が消える絞り込みは、2種類とも確認する。やめると、選択も入力も変わらない。
    await choose("回答済み");
    expect(dialogs.messages).toHaveLength(1);
    expect(dialogs.messages[0]).toContain("保存していない園児名の変更");
    await expect(all).toBeChecked();
    await expect(answered).not.toBeChecked();
    await expect(input).toHaveValue("山田 華子");
    await undistributed.click();
    expect(dialogs.messages).toHaveLength(2);
    await expect(undistributed).not.toBeChecked();
    await expect(input).toHaveValue("山田 華子");

    // 続けると絞り込み、その後の移動では確認しない。
    dialogs.accept = true;
    await undistributed.click();
    await expect(undistributed).toBeChecked();
    await expect(input).toHaveCount(0);
    expect(dialogs.messages).toHaveLength(3);
    await getBackLink(page).click();
    await expectEventList(page);
    expect(dialogs.messages).toHaveLength(3);
  });
});
