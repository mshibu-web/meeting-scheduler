import type { Page } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../src/types/database.types";
import { expect, test } from "./support/admin-test";
import { createEvent } from "./support/event-settings";
import { chooseRowAction, getRow } from "./support/roster-table";

// 個別URLの発行・配布管理（F06、T07・T08・T18）。画面の確認はPCで行う。

const URL_PATTERN = /^http:\/\/localhost:3000\/s#[A-Za-z0-9_-]{43}$/;

async function createEventWithChildren(
  client: SupabaseClient<Database>,
  title: string,
  names: string[],
) {
  const id = await createEvent(client, title);
  const { error } = await client.rpc("add_children", {
    p_event_id: id,
    p_names: names,
  });
  if (error) throw new Error(`園児を登録できません: ${error.code}`);
  return id;
}

const getUrl = (page: Page, name: string) => getRow(page, name).locator("code");
const getToolbar = (page: Page) => page.getByLabel("配布の状況");
const getSuccess = (page: Page, text: string) =>
  page.locator("p:not([role=status])").filter({ hasText: text });
/** クリップボードの文。Windowsでは改行が CRLF になるため、LF にそろえる。 */
const readClipboard = async (page: Page) =>
  (await page.evaluate(() => navigator.clipboard.readText())).replace(
    /\r\n/g,
    "\n",
  );

test.describe("個別URL", () => {
  test.beforeEach(async ({ isMobile, context }) => {
    test.skip(isMobile);
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  });

  test("一括発行すると、園児ごとに異なるURLが表示され、案内文をコピーできる（T07・T08）", async ({
    page,
    admin,
    mark,
  }) => {
    const names = ["山田 花子", "佐藤 太郎", "鈴木 一郎"];
    const id = await createEventWithChildren(
      admin.client,
      `${mark} 個人面談`,
      names,
    );
    await page.goto(`/admin/${id}/responses`);
    await expect(getToolbar(page)).toContainText("− URL未発行 3人");
    // 未発行の園児の「個別案内」には、URLの発行だけを出す（押せないボタンは出さない）。
    const hanako = getRow(page, "山田 花子");
    await expect(
      hanako.getByRole("button", { name: "「山田 花子」のURLを発行" }),
    ).toBeVisible();
    await expect(
      hanako.getByRole("button", { name: "「山田 花子」の案内文をコピー" }),
    ).toHaveCount(0);
    await expect(
      page.getByText(
        "回答受付を開始するまで、保護者がURLを開いても回答できません。",
      ),
    ).toBeVisible();

    await page
      .getByRole("button", { name: "未発行の園児にURLを発行（3人）" })
      .click();
    await expect(getSuccess(page, "3人のURLを発行しました")).toBeVisible();
    await expect(getToolbar(page)).toContainText("● 未配布 3人");

    const urls = await Promise.all(
      names.map((name) => getUrl(page, name).textContent()),
    );
    for (const url of urls) expect(url).toMatch(URL_PATTERN);
    expect(new Set(urls).size).toBe(3);

    // 1人分の案内文
    await page
      .getByRole("button", { name: "「佐藤 太郎」の案内文をコピー" })
      .click();
    await expect(getRow(page, "佐藤 太郎")).toContainText(
      "案内文をコピーしました",
    );
    expect(await readClipboard(page)).toBe(
      [
        `佐藤 太郎さんの${mark} 個人面談の日程調整を行います。`,
        "以下の専用URLより、回答期限までに面談を希望する時間帯をご回答ください。",
        "",
        "回答期限：2099年1月12日(月) 17:00",
        `回答用URL：${urls[1]}`,
        "",
        "こちらのURLは佐藤 太郎さん専用です。",
        "第三者への共有はお控えください。",
      ].join("\n"),
    );

    // すべての案内文（登録順）
    await page
      .getByRole("button", { name: "案内文を一括コピー（3人分）" })
      .click();
    const all = await readClipboard(page);
    expect(all.split("――――――――――")).toHaveLength(3);
    // ボタンは注意の枠の外に置き、近くにコピーした内容の扱いを添える。
    const notice = page.getByTestId("issued-links-notice");
    await expect(
      page.getByTestId("issued-links-warning").getByRole("button"),
    ).toHaveCount(0);
    await expect(notice).toContainText(
      "コピーした内容は適切に管理し、配布完了後は削除してください。",
    );
    expect(all.indexOf(urls[0] ?? "x")).toBeLessThan(
      all.indexOf(urls[2] ?? ""),
    );

    // コピーしただけでは、配布済みにならない。
    await expect(getToolbar(page)).toContainText("✓ 配布済み 0人");
  });

  test("配布済みを記録し、未配布だけに絞り込める", async ({
    page,
    admin,
    mark,
  }) => {
    const id = await createEventWithChildren(admin.client, `${mark} 配布`, [
      "山田 花子",
      "佐藤 太郎",
    ]);
    await page.goto(`/admin/${id}/responses`);
    await page
      .getByRole("button", { name: "未発行の園児にURLを発行（2人）" })
      .click();

    await page.getByLabel("「山田 花子」に配布済み").check();
    await expect(getRow(page, "山田 花子")).toContainText("配布済みにしました");
    await expect(getToolbar(page)).toContainText("✓ 配布済み 1人");
    await expect(page.getByLabel("「山田 花子」に配布済み")).toBeChecked();

    await page.getByLabel(/未配布だけ表示（残り 1人）/).check();
    await expect(getRow(page, "山田 花子")).toHaveCount(0);
    await expect(getRow(page, "佐藤 太郎")).toBeVisible();
    await page.getByLabel(/未配布だけ表示/).uncheck();

    // 誤りは外せる。
    await page.getByLabel("「山田 花子」に配布済み").uncheck();
    await expect(getToolbar(page)).toContainText("✓ 配布済み 0人");
  });

  test("読み込み直すとURLは表示されず、未配布の分を再発行して配布を続けられる", async ({
    page,
    admin,
    mark,
  }) => {
    const id = await createEventWithChildren(admin.client, `${mark} 復旧`, [
      "山田 花子",
      "佐藤 太郎",
      "鈴木 一郎",
    ]);
    await page.goto(`/admin/${id}/responses`);
    await page
      .getByRole("button", { name: "未発行の園児にURLを発行（3人）" })
      .click();
    const oldUrl = await getUrl(page, "佐藤 太郎").textContent();
    const token = oldUrl?.split("#")[1] ?? "";
    expect(token).toHaveLength(43);
    // 1人に送ったところで、画面を閉じてしまった。
    await page.getByLabel("「山田 花子」に配布済み").check();
    await expect(getToolbar(page)).toContainText("✓ 配布済み 1人");

    page.once("dialog", (dialog) => dialog.accept());
    await page.reload();
    await expect(page.locator("code")).toHaveCount(0);
    expect(await page.content()).not.toContain(token);
    const notice = page.getByTestId("issued-links-notice");
    await expect(notice).toContainText("未配布のURLが2人分あります。");

    // 未配布の園児には「URLを再発行」を、配布済みの園児には理由だけを出す
    // （配布済みの再発行は「…」メニューにだけ置く）。
    const taro = getRow(page, "佐藤 太郎");
    await expect(
      taro.getByRole("button", { name: "「佐藤 太郎」のURLを再発行" }),
    ).toBeVisible();
    await expect(
      taro.getByRole("button", { name: "「佐藤 太郎」の案内文をコピー" }),
    ).toHaveCount(0);
    const hanako = getRow(page, "山田 花子");
    await expect(hanako).toContainText("URLは再表示できません");
    await expect(
      hanako.getByRole("button", { name: /のURLを再発行$/ }),
    ).toHaveCount(0);
    await expect(
      hanako.getByRole("button", { name: /の案内文をコピー$/ }),
    ).toHaveCount(0);
    // 「…」メニューには残す。
    await hanako
      .getByRole("button", { name: "「山田 花子」の操作", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "「山田 花子」のURLを再発行" }),
    ).toBeVisible();
    await page.keyboard.press("Escape");

    // 未配布かつ未回答の2人だけを、名前を確かめて再発行する。
    await page
      .getByRole("button", { name: "未配布のURLを再発行（2人）" })
      .click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("以前のURLは使えなくなります");
    await expect(dialog.getByRole("listitem")).toHaveText([
      "佐藤 太郎",
      "鈴木 一郎",
    ]);
    await dialog.getByRole("button", { name: "再発行する" }).click();
    await expect(dialog).toBeHidden();

    const newUrl = await getUrl(page, "佐藤 太郎").textContent();
    expect(newUrl).toMatch(URL_PATTERN);
    expect(newUrl).not.toBe(oldUrl);
    await expect(getUrl(page, "山田 花子")).toHaveCount(0);
    await expect(getToolbar(page)).toContainText("✓ 配布済み 1人");
    await expect(notice).toContainText("画面を離れると再表示できません");
  });

  test("1人ずつ再発行でき、配布済みは未配布に戻る（T18）", async ({
    page,
    admin,
    mark,
  }) => {
    const id = await createEventWithChildren(admin.client, `${mark} 再発行`, [
      "山田 花子",
    ]);
    await page.goto(`/admin/${id}/responses`);
    await chooseRowAction(page, "「山田 花子」のURLを発行");
    await expect(getRow(page, "山田 花子")).toContainText("URLを発行しました");
    const oldUrl = await getUrl(page, "山田 花子").textContent();
    await page.getByLabel("「山田 花子」に配布済み").check();
    await expect(page.getByLabel("「山田 花子」に配布済み")).toBeChecked();

    await chooseRowAction(page, "「山田 花子」のURLを再発行");
    const dialog = page.getByRole("dialog");
    // 配布済みの再発行では、保護者の手元のURLが使えなくなることを、注意として示す。
    await expect(dialog.getByText("注意：")).toBeAttached();
    await expect(dialog).toContainText(
      "配布済みです。保護者に送ったURLは使えなくなるため",
    );
    await expect(dialog).toContainText("回答した内容は残ります");
    await dialog.getByRole("button", { name: "再発行する" }).click();

    await expect(getUrl(page, "山田 花子")).not.toHaveText(oldUrl ?? "");
    await expect(page.getByLabel("「山田 花子」に配布済み")).not.toBeChecked();
    await expect(page.getByLabel("「山田 花子」に配布済み")).not.toBeChecked();
  });

  test("URLを表示したまま画面を移動しようとすると確認する", async ({
    page,
    admin,
    mark,
  }) => {
    const id = await createEventWithChildren(admin.client, `${mark} 移動`, [
      "山田 花子",
    ]);
    await page.goto(`/admin/${id}/responses`);
    await chooseRowAction(page, "「山田 花子」のURLを発行");
    await expect(getUrl(page, "山田 花子")).toBeVisible();

    let message = "";
    page.once("dialog", (dialog) => {
      message = dialog.message();
      void dialog.dismiss();
    });
    await page.getByRole("link", { name: "面談設定" }).click();
    expect(message).toContain("再表示できません");
    await expect(page).toHaveURL(`/admin/${id}/responses`);
    await expect(getUrl(page, "山田 花子")).toBeVisible();
  });

  test("対象外の園児には、URLの操作を出さず、一括発行にも含めない", async ({
    page,
    admin,
    mark,
  }) => {
    const id = await createEventWithChildren(admin.client, `${mark} 対象外`, [
      "山田 花子",
      "佐藤 太郎",
    ]);
    await page.goto(`/admin/${id}/responses`);
    await chooseRowAction(page, "「佐藤 太郎」を対象外にする");
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "対象外にする" })
      .click();
    await expect(getRow(page, "佐藤 太郎")).toContainText("対象外にしました");

    // 対象外の園児の「…」には、URLの発行を出さない。
    await page
      .getByRole("button", { name: "「佐藤 太郎」の操作", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "「佐藤 太郎」のURLを発行" }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "「佐藤 太郎」を対象に戻す" }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await page
      .getByRole("button", { name: "未発行の園児にURLを発行（1人）" })
      .click();
    await expect(getUrl(page, "山田 花子")).toBeVisible();
    await expect(getUrl(page, "佐藤 太郎")).toHaveCount(0);
  });
});

test.describe("名簿の表", () => {
  test.beforeEach(async ({ isMobile, context }) => {
    test.skip(isMobile);
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  });

  test("見出し・配布状況・「…」メニューがあり、コピーしただけでは配布済みにしない", async ({
    page,
    admin,
    mark,
  }) => {
    const id = await createEventWithChildren(admin.client, `${mark} 表`, [
      "山田 花子",
      "佐藤 太郎",
      "鈴木 一郎",
    ]);
    await page.goto(`/admin/${id}/responses`);
    const list = page.getByRole("region", { name: /^名簿/ });
    await expect(list.getByRole("columnheader")).toHaveText([
      "園児名",
      /^個別案内/,
      "配布済み",
      "操作",
    ]);
    // 説明は1か所だけ。
    await expect(
      page.getByText("案内文をコピーし、保護者への連絡にご利用ください。"),
    ).toHaveCount(2); // 見出しの中（PC）と、スマホ用（PCでは非表示）
    await expect(
      page
        .getByText("案内文をコピーし、保護者への連絡にご利用ください。")
        .filter({ visible: true }),
    ).toHaveCount(1);
    await expect(list).toContainText("配布済み 0／3人");
    await expect(getRow(page, "鈴木 一郎")).toContainText("URL未発行");

    // 「…」メニューは、Escキーで閉じ、ボタンに戻る。
    const menu = page.getByRole("button", {
      name: "「鈴木 一郎」の操作",
      exact: true,
    });
    await menu.click();
    await expect(menu).toHaveAttribute("aria-expanded", "true");
    await expect(
      page.getByRole("button", { name: "「鈴木 一郎」を削除" }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(menu).toHaveAttribute("aria-expanded", "false");
    await expect(menu).toBeFocused();

    // コピーしただけでは、配布済みにならない。
    await chooseRowAction(page, "「山田 花子」のURLを発行");
    await page
      .getByRole("button", { name: "「山田 花子」の案内文をコピー" })
      .click();
    await expect(page.getByLabel("「山田 花子」に配布済み")).not.toBeChecked();
    await expect(list).toContainText("配布済み 0／3人");
    // 状態が違っても、「個別案内」の列の位置と行の高さはそろう。
    const boxOf = (name: string) =>
      getRow(page, name)
        .locator("tr")
        .first()
        .locator("td")
        .nth(1)
        .boundingBox();
    const issuedBox = await boxOf("山田 花子");
    const noneBox = await boxOf("鈴木 一郎");
    expect(issuedBox?.x).toBe(noneBox?.x);
    expect(issuedBox?.width).toBe(noneBox?.width);
    expect(issuedBox?.height).toBe(noneBox?.height);
    await page.getByLabel("「山田 花子」に配布済み").check();
    await expect(list).toContainText("配布済み 1／3人");

    // 対象外は、配布の対象（分母）から除く。
    await chooseRowAction(page, "「佐藤 太郎」を対象外にする");
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "対象外にする" })
      .click();
    await expect(list).toContainText("配布済み 1／2人");
    await expect(getRow(page, "佐藤 太郎")).toContainText("対象外");
  });
});

test.describe("案内文の編集", () => {
  test.beforeEach(async ({ isMobile, context }) => {
    test.skip(isMobile);
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  });

  const getEditor = (page: Page) => page.getByLabel("案内文（全員に共通）");
  const getPreview = (page: Page) => page.getByTestId("guide-preview");

  /** 差し込み項目の選択肢を開いて、1つ選ぶ。 */
  async function insertPlaceholder(page: Page, placeholder: string) {
    const menu = page.getByRole("button", { name: /差し込み項目を入れる/ });
    await expect(menu).toHaveAttribute("aria-expanded", "false");
    await menu.click();
    await page
      .getByRole("button", { name: `{${placeholder}}を入れる` })
      .click();
    // 選ぶと選択肢は閉じる。
    await expect(menu).toHaveAttribute("aria-expanded", "false");
  }

  test("差し込み項目をカーソル位置に入れて保存すると、全員分の案内文に反映される", async ({
    page,
    admin,
    mark,
  }) => {
    const id = await createEventWithChildren(admin.client, `${mark} 案内文`, [
      "山田 花子",
      "佐藤 太郎",
    ]);
    await page.goto(`/admin/${id}/responses`);

    // 編集欄とプレビューは最初から表示し、差し込み項目の選択肢は閉じている。
    const editor = getEditor(page);
    await expect(editor).toBeVisible();
    await expect(page.getByText("初期の案内文を使用中")).toBeVisible();
    await expect(getPreview(page)).toContainText(
      "山田 花子さんの" + `${mark} 案内文の日程調整を行います。`,
    );
    await expect(
      page.getByRole("button", { name: "{URL}を入れる" }),
    ).toHaveCount(0);
    // 初期の案内文のままなら、戻すボタンは出ない。
    await expect(
      page.getByRole("button", { name: "初期の案内文に戻す" }),
    ).toHaveCount(0);

    // カーソルの位置に差し込み項目を入れる。
    await editor.fill("様へ\n回答：");
    await editor.evaluate((element: HTMLTextAreaElement) =>
      element.setSelectionRange(0, 0),
    );
    await insertPlaceholder(page, "園児名");
    await expect(editor).toHaveValue("{園児名}様へ\n回答：");
    await expect(editor).toBeFocused();
    await editor.press("Control+End");
    await insertPlaceholder(page, "URL");
    await expect(editor).toHaveValue("{園児名}様へ\n回答：{URL}");
    await expect(getPreview(page)).toHaveText(
      "山田 花子様へ\n回答：（園児ごとの個別URL）",
    );

    await page.getByRole("button", { name: "案内文を保存" }).click();
    await expect(getSuccess(page, "案内文を保存しました")).toBeVisible();
    await expect(page.getByText("編集した案内文を使用中")).toBeVisible();

    // 読み込み直しても残る。
    await page.reload();
    await expect(getEditor(page)).toHaveValue("{園児名}様へ\n回答：{URL}");

    // 発行したURLのコピーと「確認・編集」に反映される。
    await page
      .getByRole("button", { name: "未発行の園児にURLを発行（2人）" })
      .click();
    const url = await getUrl(page, "佐藤 太郎").textContent();
    await page
      .getByRole("button", { name: "「佐藤 太郎」の案内文をコピー" })
      .click();
    expect(await readClipboard(page)).toBe(`佐藤 太郎様へ\n回答：${url}`);
    await page
      .getByRole("button", { name: "「佐藤 太郎」の案内文を確認・編集" })
      .click();
    await expect(getRow(page, "佐藤 太郎").getByRole("textbox")).toHaveValue(
      `佐藤 太郎様へ\n回答：${url}`,
    );
    await page
      .getByRole("button", { name: "案内文を一括コピー（2人分）" })
      .click();
    expect(await readClipboard(page)).toContain("山田 花子様へ");
  });

  test("{URL} がない・使えない差し込み項目がある案内文は保存できず、初期の案内文に戻せる", async ({
    page,
    admin,
    mark,
  }) => {
    const id = await createEventWithChildren(admin.client, `${mark} 検査`, [
      "山田 花子",
    ]);
    await page.goto(`/admin/${id}/responses`);
    const editor = getEditor(page);
    const save = page.getByRole("button", { name: "案内文を保存" });
    await expect(save).toBeDisabled();

    await editor.fill("{園児名}さん、{名前}");
    await expect(editor).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByText(/\{URL\} がありません/)).toBeVisible();
    await expect(
      page.getByText("使えない差し込み項目があります：{名前}"),
    ).toBeVisible();
    await expect(save).toBeDisabled();

    // {園児名} がないと注意するが、保存はできる。
    await editor.fill("{URL}");
    await expect(page.getByText(/\{園児名\} がありません/)).toBeVisible();
    await save.click();
    await expect(page.getByText("編集した案内文を使用中")).toBeVisible();

    await page.getByRole("button", { name: "初期の案内文に戻す" }).click();
    await expect(getPreview(page)).toContainText("山田 花子さんの");
    await save.click();
    await expect(page.getByText("初期の案内文を使用中")).toBeVisible();
  });

  test("個別案内文は保存してからコピーし、共通の案内文やほかの園児には影響しない", async ({
    page,
    admin,
    mark,
  }) => {
    const id = await createEventWithChildren(admin.client, `${mark} 個別`, [
      "山田 花子",
      "佐藤 太郎",
    ]);
    await page.goto(`/admin/${id}/responses`);
    await page
      .getByRole("button", { name: "未発行の園児にURLを発行（2人）" })
      .click();
    const hanakoUrl = await getUrl(page, "山田 花子").textContent();
    const taroUrl = await getUrl(page, "佐藤 太郎").textContent();
    const hanako = getRow(page, "山田 花子");
    const inUse = hanako.getByText("✎ 個別案内文を使用中");
    const unsaved = hanako.getByText("⚠ 未保存の変更あり");
    const save = hanako.getByRole("button", { name: "保存する" });
    const copy = page.getByRole("button", {
      name: "「山田 花子」の案内文をコピー",
    });

    // 編集前：共通の案内文を使用中で、保存は押せない。
    await page
      .getByRole("button", { name: "「山田 花子」の案内文を確認・編集" })
      .click();
    await expect(hanako.getByText("共通の案内文を使用中")).toBeVisible();
    await expect(hanako.getByText(/画面を離れると消えます/)).toBeVisible();
    await expect(save).toBeDisabled();

    // 編集中：未保存と示し、コピーの前に確かめる（コピーするのは保存済みの文）。
    const personal = hanako.getByRole("textbox");
    await personal.fill(`花子さんへ（追伸あり）\n${hanakoUrl}`);
    await expect(unsaved).toBeVisible();
    await expect(hanako.getByText("編集中（未保存）")).toBeVisible();
    await copy.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toHaveAccessibleName("保存していない編集があります");
    await dialog
      .getByRole("button", { name: "保存済みの案内文をコピー" })
      .click();
    await expect(dialog).toBeHidden();
    expect(await readClipboard(page)).toContain("山田 花子さんの");

    // 保存済み：保存した文をコピーする。
    await save.click();
    await expect(hanako.getByText("個別案内文を保存しました")).toBeVisible();
    await expect(inUse).toBeVisible();
    await expect(unsaved).toHaveCount(0);
    await copy.click();
    expect(await readClipboard(page)).toBe(
      `花子さんへ（追伸あり）\n${hanakoUrl}`,
    );

    // ほかの園児と共通の案内文は変わらない。
    await page
      .getByRole("button", { name: "「佐藤 太郎」の案内文をコピー" })
      .click();
    expect(await readClipboard(page)).toContain("佐藤 太郎さんの");
    await expect(getEditor(page)).toHaveValue(/\{園児名\}さんの/);

    // 共通の案内文を変えて保存しても、個別案内文は上書きされない。
    await getEditor(page).fill("新しい文：{URL}");
    await page.getByRole("button", { name: "案内文を保存" }).click();
    await expect(page.getByText("編集した案内文を使用中")).toBeVisible();
    await expect(personal).toHaveValue(`花子さんへ（追伸あり）\n${hanakoUrl}`);
    await page
      .getByRole("button", { name: "案内文を一括コピー（2人分）" })
      .click();
    const all = await readClipboard(page);
    expect(all).toContain("花子さんへ（追伸あり）");
    expect(all).toContain(`新しい文：${taroUrl}`);

    // 個別URLを1文字消す・別の園児のURLを混ぜると、保存できない。
    await personal.fill(`花子さんへ\n${hanakoUrl!.slice(0, -1)}`);
    await expect(
      hanako.getByText(/個別URLが消えているか、変わっています/),
    ).toBeVisible();
    await expect(save).toBeDisabled();
    await personal.fill(`${hanakoUrl}\n${taroUrl}`);
    await expect(hanako.getByText(/別の個別URLが含まれています/)).toBeVisible();
    await expect(save).toBeDisabled();

    // 保存していない編集があると、まとめてのコピーの前にも確かめる。
    await page
      .getByRole("button", { name: "案内文を一括コピー（2人分）" })
      .click();
    await expect(dialog).toContainText("1人分の個別案内文が保存されていません");
    await dialog.getByRole("button", { name: "キャンセル" }).click();

    // 変更を取り消すと、保存済みの文に戻る。
    await hanako.getByRole("button", { name: "変更を取り消す" }).click();
    await expect(personal).toHaveValue(`花子さんへ（追伸あり）\n${hanakoUrl}`);
    await expect(unsaved).toHaveCount(0);

    // 共通の案内文に戻して保存すると、共通の案内文を使う。
    await hanako.getByRole("button", { name: "共通の案内文に戻す" }).click();
    await expect(personal).toHaveValue(`新しい文：${hanakoUrl}`);
    await save.click();
    await expect(inUse).toHaveCount(0);
    await expect(hanako.getByText("共通の案内文を使用中")).toBeVisible();
    await copy.click();
    expect(await readClipboard(page)).toBe(`新しい文：${hanakoUrl}`);
  });

  test("保存していない個別案内文があるまま移動しようとすると確認する", async ({
    page,
    admin,
    mark,
  }) => {
    const id = await createEventWithChildren(admin.client, `${mark} 移動`, [
      "山田 花子",
    ]);
    await page.goto(`/admin/${id}/responses`);
    await chooseRowAction(page, "「山田 花子」のURLを発行");
    const url = await getUrl(page, "山田 花子").textContent();
    await page
      .getByRole("button", { name: "「山田 花子」の案内文を確認・編集" })
      .click();
    await getRow(page, "山田 花子").getByRole("textbox").fill(`編集中\n${url}`);

    let message = "";
    page.once("dialog", (dialog) => {
      message = dialog.message();
      void dialog.dismiss();
    });
    await page.getByRole("link", { name: "面談設定", exact: true }).click();
    expect(message).toContain("保存していない個別案内文があります");
    await expect(getRow(page, "山田 花子").getByRole("textbox")).toHaveValue(
      `編集中\n${url}`,
    );
  });

  test("再発行すると、その園児の個別案内文は取り消される", async ({
    page,
    admin,
    mark,
  }) => {
    const id = await createEventWithChildren(admin.client, `${mark} 再発行`, [
      "山田 花子",
    ]);
    await page.goto(`/admin/${id}/responses`);
    await page
      .getByRole("button", { name: "未発行の園児にURLを発行（1人）" })
      .click();
    const oldUrl = await getUrl(page, "山田 花子").textContent();
    const hanako = getRow(page, "山田 花子");
    await page
      .getByRole("button", { name: "「山田 花子」の案内文を確認・編集" })
      .click();
    await hanako.getByRole("textbox").fill(`個別の文\n${oldUrl}`);
    await hanako.getByRole("button", { name: "保存する" }).click();
    await expect(hanako.getByText("✎ 個別案内文を使用中")).toBeVisible();

    await chooseRowAction(page, "「山田 花子」のURLを再発行");
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "再発行する" })
      .click();
    await expect(getUrl(page, "山田 花子")).not.toHaveText(oldUrl!);
    const newUrl = await getUrl(page, "山田 花子").textContent();
    await expect(hanako.getByText("✎ 個別案内文を使用中")).toHaveCount(0);
    await page
      .getByRole("button", { name: "「山田 花子」の案内文をコピー" })
      .click();
    const copied = await readClipboard(page);
    expect(copied).toContain(newUrl!);
    expect(copied).not.toContain("個別の文");
  });

  test("保存していない編集があるまま移動しようとすると確認する", async ({
    page,
    admin,
    mark,
  }) => {
    const id = await createEventWithChildren(admin.client, `${mark} 未保存`, [
      "山田 花子",
    ]);
    await page.goto(`/admin/${id}/responses`);
    await getEditor(page).fill("{URL} 変更中");

    let message = "";
    page.once("dialog", (dialog) => {
      message = dialog.message();
      void dialog.dismiss();
    });
    await page.getByRole("link", { name: "面談設定" }).click();
    expect(message).toContain("保存していない変更があります");
    await expect(getEditor(page)).toHaveValue("{URL} 変更中");
  });
});

test("個別URLの欄が横にはみ出さない", async ({ page, admin, mark }) => {
  const id = await createEventWithChildren(admin.client, `${mark} 幅`, [
    "あ".repeat(50),
  ]);
  await page.goto(`/admin/${id}/responses`);
  await page
    .getByRole("button", { name: "未発行の園児にURLを発行（1人）" })
    .click();
  await expect(page.locator("code")).toBeVisible();
  // 共通の案内文の編集欄と、個別の確認・編集を開いた状態で確かめる。
  await page.getByRole("button", { name: /差し込み項目を入れる/ }).click();
  await page.getByRole("button", { name: /の案内文を確認・編集$/ }).click();
  await expect(page.getByText(/画面を離れると消えます/)).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});
