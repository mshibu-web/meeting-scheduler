import type { BrowserContext, Page } from "@playwright/test";
import { expect, test } from "./support/admin-test";
import { getRow } from "./support/roster-table";
import {
  createEventWithChildren,
  issueLink,
  openGuardian,
  openLink,
  REOPEN,
  startCollecting,
  UNAVAILABLE,
} from "./support/survey";

// 保護者の希望時間帯の回答（F14・F15、T09・T10・E04〜E06・E14・E18）と、
// 管理者の回答状況（F07、T11）。締切後の拒否（E07）はSQLテストで確認する。
// 案件は 2099-01-19 の 14:00〜14:30・14:30〜15:00・15:00〜15:30 の3つの希望時間帯
// （それぞれに面談枠が1つ）、最大2件・必須1件。

const windowButton = (page: Page, time: string) =>
  page.getByRole("button", { name: new RegExp(`^1月19日\\(月\\) ${time}`) });

test.describe("保護者の回答", () => {
  let guardian: BrowserContext;
  let parent: Page;

  test.beforeEach(
    async ({ browser, baseURL, viewport, isMobile, hasTouch, userAgent }) => {
      guardian = await openGuardian(browser, {
        baseURL,
        viewport,
        isMobile,
        hasTouch,
        userAgent,
      });
      parent = await guardian.newPage();
    },
  );
  test.afterEach(async () => {
    await guardian.close();
  });

  test("希望を押した順に選び、確認して送信でき、締切前は変更できる。管理者は回答を確認できる", async ({
    page,
    admin,
    mark,
    isMobile,
  }) => {
    const { eventId, childIds } = await createEventWithChildren(
      admin.client,
      `${mark} 回答`,
      ["山田 花子", "佐藤 太郎"],
    );
    const token = await issueLink(admin.client, eventId, childIds[0]!);
    await startCollecting(admin.client, eventId);
    await openLink(parent, token);

    // 必須・最大の数と、あと何件必要かを示す。必須に届くまで確認へ進めない（E04）。
    await expect(parent.getByText("必須 1件")).toBeVisible();
    await expect(parent.getByText("最大 2件")).toBeVisible();
    const status = parent.getByRole("status").filter({ hasText: "選択中" });
    await expect(status).toContainText("選択中 0／2件");
    await expect(status).toContainText("あと1件選んでください（必須）");
    const next = parent.getByRole("button", { name: "確認へ" });
    await expect(next).toBeDisabled();
    // 時間帯で選び、面談はその中で決まることを伝える。時間帯ごとの枠の数は見せない。
    await expect(
      parent.getByText("面談（15分）は、選んだ時間帯の中で行います。"),
    ).toBeVisible();
    await expect(windowButton(parent, "14:00")).toHaveText("14:00〜14:30");
    await expect(parent.getByText(/\d+枠/)).toHaveCount(0);

    // 押した順に第1・第2希望。最大に達したら、ほかの枠は選べない（E05）。
    await windowButton(parent, "15:00").click();
    await expect(status).toContainText("あと1件選べます（任意）");
    await expect(next).toBeEnabled();
    await windowButton(parent, "14:00").click();
    await expect(windowButton(parent, "15:00")).toHaveAccessibleName(
      /第1希望$/,
    );
    await expect(windowButton(parent, "14:00")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(windowButton(parent, "14:00")).toContainText("第2希望");
    await expect(status).toContainText("最大まで選びました");
    await expect(windowButton(parent, "14:30")).toBeDisabled();

    // もう一度押すと外し、繰り上げる。同じ枠を二重には選べない（E06）。
    await windowButton(parent, "15:00").click();
    await expect(windowButton(parent, "14:00")).toContainText("第1希望");
    await expect(windowButton(parent, "15:00")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    await windowButton(parent, "14:30").click();

    // 確認 → 修正 → 確認 → 送信
    await next.click();
    await expect(
      parent.getByRole("heading", { name: "この内容で送信しますか？" }),
    ).toBeVisible();
    const list = parent.getByRole("listitem");
    await expect(list).toHaveText([
      "第1希望1月19日(月) 14:00〜14:30",
      "第2希望1月19日(月) 14:30〜15:00",
    ]);
    await parent.getByRole("button", { name: "修正する" }).click();
    await expect(windowButton(parent, "14:30")).toContainText("第2希望");
    await next.click();
    // 二重に押しても、回答は1件のまま（E18）。
    await parent.getByRole("button", { name: "送信する" }).dblclick();
    await expect(parent.getByText("回答を受け付けました")).toBeVisible();
    await expect(list).toHaveText([
      "第1希望1月19日(月) 14:00〜14:30",
      "第2希望1月19日(月) 14:30〜15:00",
    ]);

    // 開き直しても回答を表示し、締切前は変更できる（T10）。
    await parent.reload();
    await expect(
      parent.getByRole("heading", { name: "回答済みです" }),
    ).toBeVisible();
    await parent.getByRole("button", { name: "回答を変更する" }).click();
    await expect(windowButton(parent, "14:00")).toContainText("第1希望");
    await windowButton(parent, "14:00").click();
    await expect(windowButton(parent, "14:30")).toContainText("第1希望");
    await next.click();
    await parent.getByRole("button", { name: "送信する" }).click();
    await expect(parent.getByText("回答を受け付けました")).toBeVisible();
    await expect(list).toHaveText(["第1希望1月19日(月) 14:30〜15:00"]);

    // 管理者：回答の状況と、園児ごとの回答（T11）。画面の確認はPCで行う。
    if (isMobile) return;
    await page.goto(`/admin/${eventId}/responses`);
    const summary = page.getByRole("region", { name: "人数のまとめ" });
    await expect(summary).toContainText("回答済み1人");
    await expect(summary).toContainText("未回答1人");
    await expect(summary).toContainText("回答率50%");
    const hanako = getRow(page, "山田 花子");
    const choices = hanako.getByRole("list", {
      name: "「山田 花子」の希望時間帯",
    });
    await expect(choices).toHaveCount(0);
    const open = page.getByRole("button", {
      name: "「山田 花子」の回答を確認",
    });
    await open.click();
    await expect(open).toHaveAttribute("aria-expanded", "true");
    await expect(choices.getByRole("listitem")).toHaveText([
      "第1希望1月19日(月) 14:30〜15:00",
    ]);
    await open.click();
    await expect(choices).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "「佐藤 太郎」の回答を確認" }),
    ).toHaveCount(0);
  });

  test("別の園児の画面は開けず、再発行の後に送信すると断る（E14）", async ({
    browser,
    baseURL,
    admin,
    mark,
  }) => {
    const { eventId, childIds } = await createEventWithChildren(
      admin.client,
      `${mark} 他の園児`,
      ["山田 花子", "佐藤 太郎"],
    );
    const hanako = await issueLink(admin.client, eventId, childIds[0]!);
    const taro = await issueLink(admin.client, eventId, childIds[1]!);
    await startCollecting(admin.client, eventId);

    // 太郎の画面のアドレスだけを知っていても、花子のCookieでは開けない。
    const other = await openGuardian(browser, {
      baseURL,
      viewport: { width: 1280, height: 720 },
      isMobile: false,
      hasTouch: false,
      userAgent: undefined,
    });
    const otherPage = await other.newPage();
    await openLink(otherPage, taro);
    const taroUrl = otherPage.url();
    await other.close();
    await openLink(parent, hanako);
    await parent.goto(taroUrl);
    await expect(parent.getByRole("heading", { name: REOPEN })).toBeVisible();
    await expect(parent.getByText("佐藤 太郎")).toHaveCount(0);

    // 選んでいる間に再発行されたら、送信を断り、共通の文言にする。
    await openLink(parent, hanako);
    await windowButton(parent, "14:00").click();
    await parent.getByRole("button", { name: "確認へ" }).click();
    await issueLink(admin.client, eventId, childIds[0]!);
    await parent.getByRole("button", { name: "送信する" }).click();
    await expect(
      parent.getByRole("heading", { name: UNAVAILABLE }),
    ).toBeVisible();
    const { data } = await admin.client
      .from("responses")
      .select("child_id")
      .eq("event_id", eventId);
    expect(data).toEqual([]);
  });

  test("希望時間帯が最大の希望数より少ないときは、時間帯の数を上限として示す", async ({
    admin,
    mark,
  }) => {
    const { eventId, childIds } = await createEventWithChildren(
      admin.client,
      `${mark} 枠が少ない`,
      ["山田 花子"],
      { max_choices: 5, required_choices: 1 },
    );
    const token = await issueLink(admin.client, eventId, childIds[0]!);
    await startCollecting(admin.client, eventId);
    await openLink(parent, token);

    await expect(parent.getByText("最大 3件")).toBeVisible();
    const status = parent.getByRole("status").filter({ hasText: "選択中" });
    await expect(status).toContainText("選択中 0／3件");
    for (const time of ["14:00", "14:30", "15:00"]) {
      await windowButton(parent, time).click();
    }
    await expect(status).toContainText("最大まで選びました");
  });
});

test.describe("管理者の回答状況", () => {
  test.beforeEach(({ isMobile }) => {
    test.skip(isMobile);
  });

  test("回答済み・未回答で絞り込め、対象外の園児はどちらにも含めない", async ({
    page,
    admin,
    mark,
  }) => {
    const { eventId, childIds } = await createEventWithChildren(
      admin.client,
      `${mark} 絞り込み`,
      ["山田 花子", "佐藤 太郎", "鈴木 一郎"],
    );
    await startCollecting(admin.client, eventId);
    await admin.client.rpc("set_child_excluded", {
      p_child_id: childIds[2]!,
      p_is_excluded: true,
    });
    await page.goto(`/admin/${eventId}/responses`);
    const summary = page.getByRole("region", { name: "人数のまとめ" });
    await expect(summary).toContainText("回答済み0人");
    await expect(summary).toContainText("未回答2人");
    await expect(summary).toContainText("回答率0%");

    const names = page.getByTestId("child-name");
    const filter = page.getByRole("group", { name: "回答の状況で絞り込む" });
    await expect(filter.getByLabel("すべて")).toBeChecked();
    await expect(names).toHaveText(["山田 花子", "佐藤 太郎", "鈴木 一郎"]);
    await filter.getByText("未回答").click();
    await expect(names).toHaveText(["山田 花子", "佐藤 太郎"]);
    await filter.getByText("回答済み").click();
    await expect(names).toHaveCount(0);
    await expect(page.getByText("該当する園児はいません。")).toBeVisible();
  });

  test("準備中は、回答の状況と絞り込みを出さない", async ({
    page,
    admin,
    mark,
  }) => {
    const { eventId } = await createEventWithChildren(
      admin.client,
      `${mark} 準備中`,
      ["山田 花子"],
    );
    await page.goto(`/admin/${eventId}/responses`);
    await expect(
      page.getByRole("region", { name: "人数のまとめ" }),
    ).not.toContainText("回答率");
    await expect(
      page.getByRole("group", { name: "回答の状況で絞り込む" }),
    ).toHaveCount(0);
  });
});
