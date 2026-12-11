import { expect, test } from "@playwright/test";

test("トップページから管理者ログインへ進める", async ({ page }) => {
  await page.goto("/");

  await expect(page).toHaveTitle("Meeting Scheduler");
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");
  await expect(
    page.getByRole("heading", { name: "Meeting Scheduler" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "管理者ログイン" }),
  ).toHaveAttribute("href", "/login");
  await expect(page.getByText("保護者の方は")).toHaveCount(0);
});

test("横スクロールが発生しない", async ({ page }) => {
  await page.goto("/");

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test("OSがダークモードでも配色が変わらない", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");

  await expect(page.locator("body")).toHaveCSS(
    "background-color",
    "rgb(240, 249, 252)",
  );
});

test("存在しないページでは日本語の案内を表示する", async ({ page }) => {
  const response = await page.goto("/no-such-page");

  expect(response?.status()).toBe(404);
  await expect(
    page.getByRole("heading", { name: "ページが見つかりません" }),
  ).toBeVisible();
});

for (const path of ["/", "/no-such-page"]) {
  test(`セキュリティヘッダーが設定されている: ${path}`, async ({ request }) => {
    const headers = (await request.get(path)).headers();

    expect(headers["referrer-policy"]).toBe("no-referrer");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["content-security-policy"]).toContain(
      "frame-ancestors 'none'",
    );
    expect(headers["x-powered-by"]).toBeUndefined();
  });
}
