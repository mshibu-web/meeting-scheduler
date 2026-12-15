import { expect, startAdminSession, test } from "./support/admin-test";
import { getCard } from "./support/event-settings";
import {
  CLOSED_EVENT_TIMEOUT,
  getNextDeadline,
  waitForServerTime,
} from "./support/schedule";
import {
  createEventWithChildren,
  issueLink,
  openGuardian,
  openLink,
  startCollecting,
} from "./support/survey";

// 総合テスト（工程10）。ほかの spec で、画面まで確かめていない E07・E15・E17・E18 を扱う。
// 要件のテスト項目との対応は docs/test-report.md。

const GUARDIAN = {
  viewport: { width: 390, height: 844 },
  isMobile: false,
  hasTouch: false,
  userAgent: undefined,
};

test.beforeEach(({ isMobile }) => {
  test.skip(isMobile);
});

test("E15 別の施設の管理者には、案件を一覧にも出さず、URLを直接開いても「見つからない」と案内する", async ({
  page,
  browser,
  baseURL,
  admin,
  mark,
}) => {
  const title = `${mark} 施設A`;
  const { eventId } = await createEventWithChildren(admin.client, title, [
    "山田 花子",
  ]);
  // 本人には見える（この後の「見えない」が、案件がないためではないことの確認）。
  await page.goto("/admin");
  await expect(getCard(page, title)).toBeVisible();

  const other = await browser.newContext({ baseURL });
  await other.addCookies((await startAdminSession("B")).cookies);
  const otherPage = await other.newPage();
  await otherPage.goto("/admin");
  await expect(
    otherPage.getByRole("button", { name: "ログアウト" }),
  ).toBeVisible();
  await expect(otherPage.getByText(title)).toHaveCount(0);
  for (const path of ["settings", "responses", "schedule", "print"]) {
    await otherPage.goto(`/admin/${eventId}/${path}`);
    await expect(
      otherPage.getByRole("heading", { name: "ページが見つかりません" }),
    ).toBeVisible();
    // 画面に見えないデータ（HTMLの中）にも、案件名や園児名を含めない。
    const html = await otherPage.content();
    expect(html.includes(mark) || html.includes("山田 花子")).toBe(false);
  }
  await other.close();
});

test("E17 通信に失敗しても、入力を残して失敗を伝え、やり直せる（名簿の登録・個別URLの照合・回答の送信）", async ({
  page,
  browser,
  baseURL,
  admin,
  mark,
}) => {
  const { eventId, childIds } = await createEventWithChildren(
    admin.client,
    `${mark} 通信`,
    ["山田 花子"],
  );

  // 名簿の登録
  const path = `/admin/${eventId}/responses`;
  await page.goto(path);
  const names = page.getByLabel("園児名（1行に1人）");
  await names.fill("佐藤 太郎");
  await page.route(`**${path}`, (route) => route.abort());
  await page.getByRole("button", { name: "1人を登録" }).click();
  await expect(page.getByText("処理を完了できませんでした。")).toBeVisible();
  await expect(names).toHaveValue("佐藤 太郎");
  await page.unroute(`**${path}`);
  await page.getByRole("button", { name: "1人を登録" }).click();
  await expect(
    page.getByRole("heading", { name: "名簿（2人）" }),
  ).toBeVisible();

  // 個別URLの照合
  const token = await issueLink(admin.client, eventId, childIds[0]!);
  await startCollecting(admin.client, eventId);
  const guardian = await openGuardian(browser, { baseURL, ...GUARDIAN });
  const parent = await guardian.newPage();
  await parent.route("**/api/survey/session", (route) => route.abort());
  await parent.goto(`/s#${token}`);
  await expect(
    parent.getByRole("heading", { name: "通信できませんでした" }),
  ).toBeVisible();
  await parent.unroute("**/api/survey/session");
  await parent.getByRole("button", { name: "もう一度試す" }).click();

  // 回答の送信
  await parent.getByRole("button", { name: /^1月19日\(月\) 14:30/ }).click();
  await parent.getByRole("button", { name: "確認へ" }).click();
  await parent.route("**/survey/**", (route) => route.abort());
  await parent.getByRole("button", { name: "送信する" }).click();
  await expect(parent.getByText("処理を完了できませんでした。")).toBeVisible();
  await expect(parent.getByText("回答を受け付けました")).toHaveCount(0);
  await expect(parent.getByText("14:30〜15:00")).toBeVisible();
  await parent.unroute("**/survey/**");
  await parent.getByRole("button", { name: "送信する" }).click();
  await expect(parent.getByText("回答を受け付けました")).toBeVisible();
  await guardian.close();
});

test("E18 2台のスマホから同時に送信しても、希望が混ざらず、どちらか一方の回答だけが残る", async ({
  browser,
  baseURL,
  admin,
  mark,
}) => {
  const { eventId, childIds } = await createEventWithChildren(
    admin.client,
    `${mark} 同時送信`,
    ["山田 花子"],
  );
  const token = await issueLink(admin.client, eventId, childIds[0]!);
  await startCollecting(admin.client, eventId);
  // 1台目は 14:00・14:30、2台目は 15:00・14:30 の順に選ぶ。
  const devices = await Promise.all(
    [
      ["14:00", "14:30"],
      ["15:00", "14:30"],
    ].map(async (times) => {
      const context = await openGuardian(browser, { baseURL, ...GUARDIAN });
      const parent = await context.newPage();
      await openLink(parent, token);
      for (const time of times) {
        await parent
          .getByRole("button", { name: new RegExp(`^1月19日\\(月\\) ${time}`) })
          .click();
      }
      await parent.getByRole("button", { name: "確認へ" }).click();
      return { context, parent };
    }),
  );
  await Promise.all(
    devices.map(({ parent }) =>
      parent.getByRole("button", { name: "送信する" }).click(),
    ),
  );
  for (const { parent } of devices) {
    await expect(parent.getByText("回答を受け付けました")).toBeVisible();
  }

  const { data, error } = await admin.client
    .from("response_choices")
    .select("rank, choice_windows(starts_at)")
    .eq("event_id", eventId)
    .order("rank");
  expect(error).toBeNull();
  const saved = data?.map(({ choice_windows: window }) =>
    new Date(window.starts_at).toISOString().slice(11, 16),
  );
  // 日本時間の 14:00・14:30・15:00 は、世界標準時の 05:00・05:30・06:00
  expect([
    ["05:00", "05:30"],
    ["06:00", "05:30"],
  ]).toContainEqual(saved);
  for (const { context } of devices) await context.close();
});

test("E07 希望を選んでいる途中で締切を迎えると、送信を断り、受付終了の表示に変わる", async ({
  browser,
  baseURL,
  admin,
  mark,
}) => {
  test.setTimeout(CLOSED_EVENT_TIMEOUT);
  const deadline = getNextDeadline();
  const { eventId, childIds } = await createEventWithChildren(
    admin.client,
    `${mark} 締切`,
    ["山田 花子"],
    { answer_deadline: deadline.toISOString() },
  );
  const token = await issueLink(admin.client, eventId, childIds[0]!);
  await startCollecting(admin.client, eventId);
  const guardian = await openGuardian(browser, { baseURL, ...GUARDIAN });
  const parent = await guardian.newPage();
  await openLink(parent, token);
  await parent.getByRole("button", { name: /^1月19日\(月\) 14:00/ }).click();
  await parent.getByRole("button", { name: "確認へ" }).click();

  await waitForServerTime(deadline);
  await parent.getByRole("button", { name: "送信する" }).click();
  await expect(
    parent.getByRole("heading", { name: "回答の受付は終了しました" }),
  ).toBeVisible();
  await expect(parent.getByRole("button", { name: "送信する" })).toHaveCount(0);
  const { count, error } = await admin.client
    .from("responses")
    .select("child_id", { count: "exact", head: true })
    .eq("event_id", eventId);
  expect(error).toBeNull();
  expect(count).toBe(0);
  await guardian.close();
});
