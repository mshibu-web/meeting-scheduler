import { expect, test } from "@playwright/test";
import { getDevProject } from "./support/dev-project";
import { getTestAdmin, signIn, submitLogin } from "./support/test-admin";

// Supabaseのログイン回数の制限（短時間の連続）に達しないよう、ログインは必要最小限にする。
// 失敗時に値が表示されるため、Cookieの値やパスワードを expect に渡さない。

function getAuthCookieName() {
  const projectRef = new URL(getDevProject().url).hostname.split(".")[0];
  return `sb-${projectRef}-auth-token`;
}

test.describe("ログインとログアウト", () => {
  test("T01 ログインすると管理画面を利用でき、ログアウトすると使えなくなる", async ({
    page,
  }) => {
    await signIn(page, getTestAdmin("A"));
    const heading = page.getByRole("heading", {
      name: "ダッシュボード",
      includeHidden: true,
    });
    await expect(heading).toBeVisible();

    await page.reload();
    await expect(heading).toBeVisible();

    await page.goto("/login");
    await expect(page).toHaveURL("/admin");

    await page.getByRole("button", { name: "ログアウト" }).click();
    await expect(page).toHaveURL("/login");

    // ログアウト後は「戻る」でも、前の画面が裏にも残っていない。
    await expect(heading).toHaveCount(0);
    await page.goBack();
    await expect(page).toHaveURL("/login");
    await page.goto("/admin");
    await expect(page).toHaveURL("/login");
  });

  test("E01 パスワードが違うと、どちらが違うか示さずに拒否する", async ({
    page,
  }) => {
    const admin = getTestAdmin("A");
    await page.goto("/login");

    for (const email of [admin.email, "no-such-user@example.com"]) {
      await submitLogin(page, { email, password: "wrong-dummy-password" });
      // Next.jsの画面移動の通知も role="alert" を持つため、フォームの中に限る。
      await expect(page.locator("form").getByRole("alert")).toHaveText(
        "⚠ メールアドレスまたはパスワードが違います。",
      );
      await expect(page).toHaveURL("/login");
      await expect(page.getByLabel("メールアドレス")).toHaveValue(email);
      await expect(page.getByLabel("パスワード")).toHaveValue("");
    }
  });

  test("ログインのCookieはブラウザを閉じるまでで、JavaScriptから読めず、管理画面は保存されない", async ({
    page,
    context,
  }) => {
    await signIn(page, getTestAdmin("A"));

    const cookies = (await context.cookies()).filter(({ name }) =>
      name.startsWith(getAuthCookieName()),
    );
    expect(cookies.length).toBeGreaterThan(0);
    for (const { httpOnly, sameSite, expires } of cookies) {
      // expires が -1 のCookieは、ブラウザを閉じると消える。
      expect({ httpOnly, sameSite, expires }).toEqual({
        httpOnly: true,
        sameSite: "Lax",
        expires: -1,
      });
    }
    expect(
      await page.evaluate(() => document.cookie.includes("auth-token")),
    ).toBe(false);

    const response = await page.reload();
    expect(response?.headers()["cache-control"]).toContain("no-store");
  });
});

test.describe("未ログイン", () => {
  for (const path of ["/admin", "/admin/no-such-event/settings"]) {
    test(`ログイン画面に案内する: ${path}`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL("/login");
    });
  }

  test("偽造したCookieでは、管理画面を利用できない", async ({
    page,
    context,
    baseURL,
  }) => {
    const encode = (value: object) =>
      Buffer.from(JSON.stringify(value)).toString("base64url");
    const expiresAt = Math.floor(Date.now() / 1000) + 3600;
    const claims = {
      sub: "00000000-0000-4000-8000-000000000001",
      role: "authenticated",
      exp: expiresAt,
    };
    for (const alg of ["none", "HS256", "ES256"]) {
      const token = `${encode({ alg, typ: "JWT", kid: "x" })}.${encode(claims)}.c2ln`;
      const session = {
        access_token: token,
        refresh_token: "dummy",
        token_type: "bearer",
        expires_in: 3600,
        expires_at: expiresAt,
        user: { id: claims.sub },
      };
      await context.addCookies([
        {
          name: getAuthCookieName(),
          value: `base64-${encode(session)}`,
          url: baseURL,
        },
      ]);
      await page.goto("/admin");
      await expect(page).toHaveURL("/login");
    }
  });
});

test.describe("入力欄と送信ボタン（共通部品）", () => {
  test("入力の誤りを項目のそばに表示し、読み上げの対象にする", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel("メールアドレス").fill("abc");
    await page.getByRole("button", { name: "ログイン" }).click();

    const email = page.getByLabel("メールアドレス");
    await expect(email).toHaveAccessibleDescription(
      /メールアドレスを正しく入力してください。/,
    );
    await expect(email).toHaveAttribute("aria-invalid", "true");
    await expect(email).toHaveValue("abc");
    await expect(page.getByLabel("パスワード")).toHaveAccessibleDescription(
      /パスワードを入力してください。/,
    );
  });

  test("送信中は押せず、表示が変わる", async ({ page }) => {
    await page.goto("/login");
    let release = () => {};
    const released = new Promise<void>((resolve) => (release = resolve));
    await page.route("**/login", async (route) => {
      if (route.request().method() === "POST") await released;
      await route.continue();
    });

    await page.getByRole("button", { name: "ログイン" }).click();
    await expect(
      page.getByRole("button", { name: "ログイン中…" }),
    ).toBeDisabled();
    release();
    await expect(
      page.getByRole("button", { name: "ログイン", exact: true }),
    ).toBeEnabled();
  });

  test("横スクロールが発生しない", async ({ page }) => {
    await page.goto("/login");
    const overflow = () =>
      page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
    expect(await overflow()).toBeLessThanOrEqual(0);

    await signIn(page, getTestAdmin("A"));
    expect(await overflow()).toBeLessThanOrEqual(0);
  });
});

test.describe("JavaScriptが無効な場合", () => {
  test.use({ javaScriptEnabled: false });

  test("送信ボタンを押せない", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("button", { name: "ログイン" })).toBeDisabled();
  });
});
