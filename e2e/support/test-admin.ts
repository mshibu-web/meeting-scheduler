import { loadEnvFile } from "node:process";
import type { Page } from "@playwright/test";
import { getDevProject } from "./dev-project";

export type TestAdmin = { email: string; password: string };

/** 画面に入力する目印。本物のパスワードは、画面に一切入力しない。 */
const PASSWORD_PLACEHOLDER = "password-placeholder-for-e2e";

/** テスト専用の管理者の認証情報。A と B は、別々の施設の役。 */
export function getTestAdmin(name: "A" | "B"): TestAdmin {
  getDevProject();
  try {
    loadEnvFile(".env.test.local");
  } catch {
    // ファイルがなければ、下の検査で案内する。
  }
  const email = process.env[`TEST_ADMIN_${name}_EMAIL`];
  const password = process.env[`TEST_ADMIN_${name}_PASSWORD`];
  if (!email || !password) {
    throw new Error(
      `テスト用の管理者${name}の認証情報がありません（docs/test-accounts.md）。`,
    );
  }
  return { email, password };
}

/**
 * ログイン画面から送信する。
 *
 * 入力欄の値は、Playwrightのエラー文や失敗時の記録に残る。そのため画面には目印を入力し、
 * 送信の途中で本物のパスワードに差し替える。
 */
export async function submitLogin(page: Page, { email, password }: TestAdmin) {
  await page.route("**/login", async (route) => {
    const body = route.request().postData();
    try {
      if (body?.includes(PASSWORD_PLACEHOLDER)) {
        await route.continue({
          postData: body.replace(PASSWORD_PLACEHOLDER, password),
        });
      } else {
        await route.fallback();
      }
    } catch {
      // 元のエラーは送信内容を含みうるため、表示しない。
      throw new Error("ログインの内容を送信できませんでした。");
    }
  });
  await page.getByLabel("メールアドレス").fill(email);
  await page.getByLabel("パスワード").fill(PASSWORD_PLACEHOLDER);
  await page.getByRole("button", { name: "ログイン" }).click();
}

export async function signIn(page: Page, admin: TestAdmin) {
  await page.goto("/login");
  await submitLogin(page, admin);
  await page.waitForURL("/admin");
  await page.unroute("**/login");
}
