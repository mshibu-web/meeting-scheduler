import type { Page } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../src/types/database.types";
import { expect, test } from "./support/admin-test";
import { createEvent, getCard } from "./support/event-settings";

// 名簿（F05、T06）。画面の確認はPCで行い、スマートフォンでは、はみ出しだけを確認する。

async function addChildren(
  client: SupabaseClient<Database>,
  eventId: string,
  names: string[],
) {
  const { error } = await client.rpc("add_children", {
    p_event_id: eventId,
    p_names: names,
  });
  if (error) throw new Error(`園児を登録できません: ${error.code}`);
}

const getTextarea = (page: Page) => page.getByLabel("園児名（1行に1人）");
const getList = (page: Page) =>
  page
    .getByRole("region", { name: /^名簿/ })
    .getByRole("listitem")
    .filter({
      has: page.getByRole("list", { name: "状態" }),
    });
/** 画面に表示した成功のメッセージ（読み上げ用の見えない文は除く）。 */
const getSuccess = (page: Page, text: string) =>
  page.locator("p:not([role=status])").filter({ hasText: text });
const getRow = (page: Page, name: string) =>
  getList(page).filter({ hasText: name });

test.describe("名簿", () => {
  test.beforeEach(({ isMobile }) => {
    test.skip(isMobile);
  });

  test("貼り付けた名前を、空行を除いてまとめて登録できる（T06）", async ({
    page,
    admin,
    mark,
  }) => {
    const id = await createEvent(admin.client, `${mark} 名簿`, {
      planned_child_count: 3,
    });
    await page.goto(`/admin/${id}/responses`);
    await expect(
      page.getByRole("link", { name: "名簿・回答" }),
    ).toHaveAttribute("aria-current", "page");
    await expect(
      page.getByText("まだ園児が登録されていません。"),
    ).toBeVisible();

    // Excelの2列（姓・名）、空行、全角の空白、同姓同名を含む。
    await getTextarea(page).fill("山田\t花子\n\n　佐藤 太郎　\n山田\t花子\n");
    await expect(
      page.getByText("登録する人数：3人（空行 1行は除きます）"),
    ).toBeVisible();
    await expect(page.getByText(/同じ名前があります：山田 花子/)).toBeVisible();
    await page.getByRole("button", { name: "3人を登録" }).click();

    await expect(getSuccess(page, "3人を登録しました")).toBeVisible();
    await expect(getTextarea(page)).toHaveValue("");
    await expect(
      page.getByRole("heading", { name: "名簿（3人）" }),
    ).toBeVisible();
    await expect(getRow(page, "山田 花子")).toHaveCount(2);
    await expect(getRow(page, "佐藤 太郎")).toHaveCount(1);
    await expect(getRow(page, "佐藤 太郎")).toContainText("URL未発行");
    // 予定人数と登録人数が同じなら、違いの知らせは出さない。
    await expect(page.getByText(/予定人数.*が違います/)).toHaveCount(0);
  });

  test("登録できない入力は、理由を示してボタンを押せなくする", async ({
    page,
    admin,
    mark,
  }) => {
    const id = await createEvent(admin.client, `${mark} 入力`);
    await page.goto(`/admin/${id}/responses`);
    const textarea = getTextarea(page);

    await textarea.fill("\n 　\n");
    await expect(page.getByRole("button", { name: "登録" })).toBeDisabled();

    await textarea.fill(`山田 花子\n${"あ".repeat(51)}`);
    await expect(textarea).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByText(/50文字を超える名前があります/)).toBeVisible();
    await expect(
      page.getByRole("button", { name: "2人を登録" }),
    ).toBeDisabled();

    await textarea.fill("あ".repeat(50));
    await expect(page.getByRole("button", { name: "1人を登録" })).toBeEnabled();
  });

  test("登録済みと合わせて100人を超える登録はできない", async ({
    page,
    admin,
    mark,
  }) => {
    const id = await createEvent(admin.client, `${mark} 上限`);
    await addChildren(
      admin.client,
      id,
      Array.from({ length: 99 }, (_, i) => `園児${i + 1}`),
    );
    await page.goto(`/admin/${id}/responses`);
    await getTextarea(page).fill("追加1\n追加2");
    await expect(
      page.getByText(/合わせて100人までです（あと1人）/),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "2人を登録" }),
    ).toBeDisabled();
  });

  test("入力した順に並び、追加・修正・対象外・削除をしても順は変わらない", async ({
    page,
    admin,
    mark,
  }) => {
    const id = await createEvent(admin.client, `${mark} 並び順`);
    // 50音順・ID順と一致しない順で登録する。
    const names = [
      "渡辺 一郎",
      "相田 二郎",
      "山本 三郎",
      "伊藤 四郎",
      "佐藤 五郎",
    ];
    await page.goto(`/admin/${id}/responses`);
    await getTextarea(page).fill(names.join("\n"));
    await page.getByRole("button", { name: "5人を登録" }).click();
    await expect(getList(page)).toHaveCount(5);
    const expectOrder = (expected: string[]) =>
      expect(getList(page).getByTestId("child-name")).toHaveText(expected);
    await expectOrder(names);

    // 追加した園児は最後に並ぶ。
    await getTextarea(page).fill("青木 六郎");
    await page.getByRole("button", { name: "1人を登録" }).click();
    await expectOrder([...names, "青木 六郎"]);

    // 名前を修正しても、対象外にしても、位置は変わらない。
    await page
      .getByRole("button", { name: "「相田 二郎」の名前を修正" })
      .click();
    await page.getByLabel("「相田 二郎」の新しい名前").fill("相田 次郎");
    await page.getByRole("button", { name: "保存" }).click();
    await getRow(page, "山本 三郎")
      .getByRole("button", { name: "対象外にする" })
      .click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "対象外にする" })
      .click();
    await expect(getRow(page, "山本 三郎")).toContainText("対象外にしました");

    // 削除しても、残りの順は変わらない。
    await page.getByRole("button", { name: "「伊藤 四郎」を削除" }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "削除する" })
      .click();
    await expectOrder([
      "渡辺 一郎",
      "相田 次郎",
      "山本 三郎",
      "佐藤 五郎",
      "青木 六郎",
    ]);

    // 開き直しても同じ順になる。
    await page.reload();
    await expectOrder([
      "渡辺 一郎",
      "相田 次郎",
      "山本 三郎",
      "佐藤 五郎",
      "青木 六郎",
    ]);
  });

  test("予定人数と登録人数が違うと知らせる", async ({ page, admin, mark }) => {
    const id = await createEvent(admin.client, `${mark} 予定`, {
      planned_child_count: 5,
    });
    await addChildren(admin.client, id, ["山田 花子", "佐藤 太郎"]);
    await page.goto(`/admin/${id}/responses`);
    const notice = page.getByTestId("headcount-gap");
    await expect(notice).toHaveText(
      "注意：予定人数（5人）と登録人数（2人）が違います。名簿か、面談設定の予定人数を確認してください。",
    );
    // 注意の配色（淡いオレンジの背景・オレンジの枠線・濃いオレンジの文字）と、アイコン
    await expect(notice).toHaveCSS("background-color", "rgb(255, 247, 237)");
    await expect(notice).toHaveCSS("border-top-color", "rgb(253, 186, 116)");
    await expect(notice).toHaveCSS("color", "rgb(154, 52, 18)");
    await expect(notice.locator("svg")).toBeVisible();

    // 対象外は登録人数に数えないため、対象外にすると違いが広がる（判定は変えていない）。
    const child = await admin.client
      .from("children")
      .select("id")
      .eq("event_id", id)
      .eq("name", "佐藤 太郎")
      .single();
    expect(child.error?.code).toBeUndefined();
    const excluded = await admin.client.rpc("set_child_excluded", {
      p_child_id: child.data?.id ?? "",
      p_is_excluded: true,
    });
    expect(excluded.error?.code).toBeUndefined();
    await page.reload();
    await expect(notice).toContainText("登録人数（1人）");

    // 人数が同じになると消える。
    await addChildren(admin.client, id, [
      "鈴木 一郎",
      "高橋 二郎",
      "田中 三郎",
      "伊藤 四郎",
    ]);
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "名簿（6人）" }),
    ).toBeVisible();
    await expect(notice).toHaveCount(0);
  });

  test("名前を修正できる。空の名前は保存せず、Escで取り消せる", async ({
    page,
    admin,
    mark,
  }) => {
    const id = await createEvent(admin.client, `${mark} 修正`);
    await addChildren(admin.client, id, ["山田 花子"]);
    await page.goto(`/admin/${id}/responses`);

    await page
      .getByRole("button", { name: "「山田 花子」の名前を修正" })
      .click();
    const input = page.getByLabel("「山田 花子」の新しい名前");
    await expect(input).toBeFocused();
    await input.fill("　");
    await page.getByRole("button", { name: "保存" }).click();
    await expect(input).toHaveAttribute("aria-invalid", "true");
    await expect(
      page.getByRole("alert").filter({ hasText: "1〜50文字" }),
    ).toBeVisible();

    await input.press("Escape");
    await expect(input).toHaveCount(0);

    await page
      .getByRole("button", { name: "「山田 花子」の名前を修正" })
      .click();
    await page.getByLabel("「山田 花子」の新しい名前").fill("山田 華子");
    await page.getByRole("button", { name: "保存" }).click();
    await expect(getRow(page, "山田 華子")).toContainText("名前を修正しました");
  });

  test("対象外にして戻せる。対象外は登録人数に数えない", async ({
    page,
    admin,
    mark,
  }) => {
    const id = await createEvent(admin.client, `${mark} 対象外`);
    await addChildren(admin.client, id, ["山田 花子", "佐藤 太郎"]);
    await page.goto(`/admin/${id}/responses`);

    await getRow(page, "山田 花子")
      .getByRole("button", { name: "対象外にする" })
      .click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("同じURLで再び回答できます");
    await dialog.getByRole("button", { name: "対象外にする" }).click();
    await expect(dialog).toBeHidden();

    await expect(getRow(page, "山田 花子")).toContainText("対象外");
    await expect(getRow(page, "山田 花子")).toContainText("対象外にしました");
    await expect(page.getByText("（ほかに対象外 1人）")).toBeVisible();

    await page
      .getByRole("button", { name: "「山田 花子」を対象に戻す" })
      .click();
    await expect(getRow(page, "山田 花子")).toContainText("対象に戻しました");
    await expect(page.getByText(/ほかに対象外/)).toHaveCount(0);
  });

  test("準備中は園児を削除できる", async ({ page, admin, mark }) => {
    const id = await createEvent(admin.client, `${mark} 削除`);
    await addChildren(admin.client, id, ["山田 花子", "佐藤 太郎"]);
    await page.goto(`/admin/${id}/responses`);

    await page.getByRole("button", { name: "「山田 花子」を削除" }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "削除する" })
      .click();
    await expect(getSuccess(page, "削除しました")).toBeVisible();
    await expect(getRow(page, "山田 花子")).toHaveCount(0);
    await expect(
      page.getByRole("heading", { name: "名簿（1人）" }),
    ).toBeVisible();
  });

  test("登録していない名前があるまま移動しようとすると確認する", async ({
    page,
    admin,
    mark,
  }) => {
    const id = await createEvent(admin.client, `${mark} 未登録`);
    await page.goto(`/admin/${id}/responses`);
    await getTextarea(page).fill("山田 花子");

    page.once("dialog", (dialog) => dialog.dismiss());
    await page.getByRole("link", { name: "面談設定" }).click();
    await expect(page).toHaveURL(`/admin/${id}/responses`);
    await expect(getTextarea(page)).toHaveValue("山田 花子");
  });

  test("ダッシュボードから名簿の画面へ移動できる", async ({
    page,
    admin,
    mark,
  }) => {
    const title = `${mark} 案内`;
    const id = await createEvent(admin.client, title);
    await page.goto("/admin");
    const card = getCard(page, title);
    await expect(card).toContainText("名簿に園児を登録してください。");
    await card.getByRole("link", { name: "名簿を登録する" }).click();
    await expect(page).toHaveURL(`/admin/${id}/responses`);

    await page.getByRole("link", { name: "面談設定" }).click();
    await expect(page.getByRole("heading", { name: "面談設定" })).toBeVisible();
    await expect(page.getByRole("link", { name: "面談設定" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  for (const path of [
    "/admin/no-such-event/responses",
    "/admin/00000000-0000-4000-8000-000000000000/responses",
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

test("名簿の画面が横にはみ出さない", async ({ page, admin, mark }) => {
  const id = await createEvent(
    admin.client,
    `${mark} ${"長い名前".repeat(12)}`,
  );
  await addChildren(admin.client, id, ["あ".repeat(50), "山田 花子"]);
  await page.goto(`/admin/${id}/responses`);
  await expect(page.locator("main h1")).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});
