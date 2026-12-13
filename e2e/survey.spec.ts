import { createHash, randomBytes } from "node:crypto";
import type { Browser, BrowserContext, Page } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../src/types/database.types";
import { expect, test } from "./support/admin-test";
import { createEvent } from "./support/event-settings";

// 保護者の個別URLの受け取り（S06）と、Cookie での表示（S07〜S09）。
// T18・E12・E13、docs/design.md 6章の個別URL方式。

const UNAVAILABLE = "このリンクは現在ご利用いただけません。";
const REOPEN = "配布されたURLをもう一度開いてください";

/** 子ども3人分の枠を持つ案件の設定（2099-01-19 14:00〜15:00、15分＋休憩5分）。 */
const THREE_SLOTS = [
  ["14:00", "14:15"],
  ["14:20", "14:35"],
  ["14:40", "14:55"],
].map(([start, end]) => ({
  starts_at: `2099-01-19T${start}:00+09:00`,
  ends_at: `2099-01-19T${end}:00+09:00`,
}));

type Admin = SupabaseClient<Database>;

/** 管理者の画面と同じ形のトークンを作り、DBにはハッシュだけを渡して発行する。 */
async function issueLink(admin: Admin, eventId: string, childId: string) {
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
async function createEventWithChildren(
  admin: Admin,
  title: string,
  names: string[],
) {
  const eventId = await createEvent(admin, title, { slots: THREE_SLOTS });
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

async function startCollecting(admin: Admin, eventId: string) {
  const { error } = await admin.rpc("start_collecting", {
    p_event_id: eventId,
  });
  if (error) throw new Error(`受付を開始できません: ${error.code}`);
}

/** 保護者のスマホ（管理者のログインがない、別のブラウザ）を開く。 */
async function openGuardian(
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
type GuardianOptions = {
  baseURL: string | undefined;
  viewport: { width: number; height: number } | null;
  isMobile: boolean;
  hasTouch: boolean;
  userAgent: string | undefined;
};

/** 個別URLを開き、照合の結果の画面まで待つ。 */
async function openLink(page: Page, token: string) {
  await page.goto(`/s#${token}`);
  await expect(page.getByText("確認しています…")).toHaveCount(0);
}

const surveyCookies = async (context: BrowserContext) =>
  (await context.cookies()).filter((cookie) => cookie.name === "survey_token");

test.describe("保護者の個別URL", () => {
  let guardian: BrowserContext;
  let page: Page;

  test.beforeEach(
    async ({ browser, baseURL, viewport, isMobile, hasTouch, userAgent }) => {
      guardian = await openGuardian(browser, {
        baseURL,
        viewport,
        isMobile,
        hasTouch,
        userAgent,
      });
      page = await guardian.newPage();
    },
  );
  test.afterEach(async () => {
    await guardian.close();
  });

  test("個別URLを開くと、トークンを残さずに園児の画面へ移り、Cookie で表示する", async ({
    admin,
    mark,
  }) => {
    const title = `${mark} 受け取り`;
    const { eventId, childIds } = await createEventWithChildren(
      admin.client,
      title,
      ["山田 花子"],
    );
    const token = await issueLink(admin.client, eventId, childIds[0]!);
    await startCollecting(admin.client, eventId);

    const sessionResponse = page.waitForResponse("**/api/survey/session");
    await openLink(page, token);
    // 照合の応答は保存させない。
    expect((await sessionResponse).headers()["cache-control"]).toBe("no-store");

    await expect(page).toHaveURL(/\/survey\/[0-9a-f-]{36}$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    await expect(page.getByText("山田 花子さん")).toBeVisible();
    await expect(page.getByText("2099年1月12日(月) 17:00")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "希望日時をお選びください" }),
    ).toBeVisible();

    // トークンはアドレス欄・画面・履歴に残さない。
    expect(page.url()).not.toContain(token);
    expect(await page.content()).not.toContain(token);
    await page.goBack();
    expect(page.url()).not.toContain(token);
    await page.goForward();

    // Cookie は JavaScript から読めず、HTTPS だけで送り、その園児の画面だけに限る。
    const linkId = new URL(page.url()).pathname.split("/").pop();
    const [cookie] = await surveyCookies(guardian);
    expect(cookie).toMatchObject({
      httpOnly: true,
      secure: true,
      sameSite: "Lax",
      path: `/survey/${linkId}`,
    });
    const hours = (cookie!.expires * 1000 - Date.now()) / 3_600_000;
    expect(hours).toBeGreaterThan(23.9);
    expect(hours).toBeLessThanOrEqual(24);
    expect(await page.evaluate(() => document.cookie)).not.toContain(token);

    // 表示のたびに照合する。画面は保存させない。
    const reloaded = await page.reload();
    expect(reloaded?.headers()["cache-control"]).toMatch(/no-store/);
    await expect(page.getByText("山田 花子さん")).toBeVisible();
  });

  test("Cookie の期限が切れても、同じ個別URLを開き直せば表示できる", async ({
    admin,
    mark,
  }) => {
    const { eventId, childIds } = await createEventWithChildren(
      admin.client,
      `${mark} 期限切れ`,
      ["山田 花子"],
    );
    const token = await issueLink(admin.client, eventId, childIds[0]!);
    await startCollecting(admin.client, eventId);
    await openLink(page, token);
    const surveyUrl = page.url();

    // 期限切れ（Cookie がなくなった状態）では、開き直しを案内する。
    await guardian.clearCookies();
    await page.goto(surveyUrl);
    await expect(page.getByRole("heading", { name: REOPEN })).toBeVisible();
    await expect(page.getByText("山田 花子")).toHaveCount(0);

    await openLink(page, token);
    await expect(page).toHaveURL(surveyUrl);
    await expect(page.getByText("山田 花子さん")).toBeVisible();
  });

  test("再発行すると、古いURLも、古いURLで得た Cookie も使えず、新しいURLは使える", async ({
    admin,
    mark,
  }) => {
    const { eventId, childIds } = await createEventWithChildren(
      admin.client,
      `${mark} 再発行`,
      ["山田 花子"],
    );
    const oldToken = await issueLink(admin.client, eventId, childIds[0]!);
    await startCollecting(admin.client, eventId);
    await openLink(page, oldToken);
    const oldSurveyUrl = page.url();

    const newToken = await issueLink(admin.client, eventId, childIds[0]!);

    // 開いていた画面（古い Cookie）
    await page.reload();
    await expect(
      page.getByRole("heading", { name: UNAVAILABLE }),
    ).toBeVisible();
    await expect(page.getByText("山田 花子")).toHaveCount(0);
    // 古いURL
    await openLink(page, oldToken);
    await expect(
      page.getByRole("heading", { name: UNAVAILABLE }),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/s$/);
    // 新しいURL
    await openLink(page, newToken);
    await expect(page).not.toHaveURL(oldSurveyUrl);
    await expect(page.getByText("山田 花子さん")).toBeVisible();
  });

  test("利用できないURLは、理由によらず同じ文言で、個人情報を出さない", async ({
    admin,
    mark,
  }) => {
    const { eventId, childIds } = await createEventWithChildren(
      admin.client,
      `${mark} 利用不可`,
      ["山田 花子", "佐藤 太郎"],
    );
    const hanako = await issueLink(admin.client, eventId, childIds[0]!);
    const taro = await issueLink(admin.client, eventId, childIds[1]!);

    const expectUnavailable = async (hash: string) => {
      await page.goto(`/s${hash}`);
      await expect(
        page.getByRole("heading", { name: UNAVAILABLE }),
      ).toBeVisible();
      await expect(page.locator("main")).toHaveText(
        `${UNAVAILABLE}ご不明な点は、園・学校にお問い合わせください。`,
      );
      expect(await surveyCookies(guardian)).toHaveLength(0);
    };

    // 受付開始の前
    await expectUnavailable(`#${hanako}`);
    // トークンがない・形が違う・存在しない
    await expectUnavailable("");
    await expectUnavailable("#abc");
    await expectUnavailable(`#${randomBytes(32).toString("base64url")}`);
    await expectUnavailable(`#${hanako.slice(0, -1)}%`);

    // 対象外にした園児（対象に戻すと、同じURLで使える）
    await startCollecting(admin.client, eventId);
    const excluded = await admin.client.rpc("set_child_excluded", {
      p_child_id: childIds[1]!,
      p_is_excluded: true,
    });
    expect(excluded.error).toBeNull();
    await expectUnavailable(`#${taro}`);
    const restored = await admin.client.rpc("set_child_excluded", {
      p_child_id: childIds[1]!,
      p_is_excluded: false,
    });
    expect(restored.error).toBeNull();
    await openLink(page, taro);
    await expect(page.getByText("佐藤 太郎さん")).toBeVisible();
  });

  test("同じスマホで兄弟姉妹のURLを開いても、それぞれの園児として表示する", async ({
    admin,
    mark,
  }) => {
    const { eventId, childIds } = await createEventWithChildren(
      admin.client,
      `${mark} 兄弟姉妹`,
      ["山田 花子", "山田 一郎"],
    );
    const hanako = await issueLink(admin.client, eventId, childIds[0]!);
    const ichiro = await issueLink(admin.client, eventId, childIds[1]!);
    await startCollecting(admin.client, eventId);

    await openLink(page, hanako);
    const hanakoUrl = page.url();
    await openLink(page, ichiro);
    const ichiroUrl = page.url();
    expect(ichiroUrl).not.toBe(hanakoUrl);
    await expect(page.getByText("山田 一郎さん")).toBeVisible();

    await page.goto(hanakoUrl);
    await expect(page.getByText("山田 花子さん")).toBeVisible();
    await expect(page.getByText("山田 一郎")).toHaveCount(0);
    expect(await surveyCookies(guardian)).toHaveLength(2);
  });
});

test.describe("照合の API", () => {
  test.beforeEach(({ isMobile }) => {
    test.skip(isMobile);
  });

  test("ほかのサイトからの送信・JSON 以外・大きすぎる本文を断り、Cookie を出さない", async ({
    playwright,
    baseURL,
  }) => {
    const request = await playwright.request.newContext({ baseURL });
    const token = randomBytes(32).toString("base64url");
    const post = (headers: Record<string, string>, data: string) =>
      // 文字列のままだと JSON として包み直されるため、本文はそのまま送る。
      request.post("/api/survey/session", { headers, data: Buffer.from(data) });
    const json = { "Content-Type": "application/json" };
    const origin = { Origin: baseURL ?? "" };

    const cases = [
      [403, await post({ ...json }, JSON.stringify({ token }))],
      [
        403,
        await post(
          { ...json, Origin: "https://evil.example.com" },
          JSON.stringify({ token }),
        ),
      ],
      [
        400,
        await post(
          { ...origin, "Content-Type": "text/plain" },
          JSON.stringify({ token }),
        ),
      ],
      [400, await post({ ...origin, ...json }, "{")],
      [
        400,
        await post(
          { ...origin, ...json },
          JSON.stringify({ token, padding: "x".repeat(200) }),
        ),
      ],
      [404, await post({ ...origin, ...json }, JSON.stringify({ token }))],
      [404, await post({ ...origin, ...json }, JSON.stringify({ token: 1 }))],
    ] as const;
    for (const [index, [status, response]] of cases.entries()) {
      expect(response.status(), `ケース${index}`).toBe(status);
      expect(await response.json()).toEqual({ ok: false });
      expect(response.headers()["set-cookie"]).toBeUndefined();
      expect(response.headers()["cache-control"]).toBe("no-store");
    }
    await request.dispose();
  });
});
