import { defineConfig, devices } from "@playwright/test";

const PORT = 3000;
const baseURL = `http://localhost:${PORT}`;

// テスト用の認証情報を記録に残さない（docs/design.md 13章）。
// 失敗時に、画面の内容をファイルに書き出さない。
process.env.PLAYWRIGHT_NO_COPY_PROMPT = "1";

export default defineConfig({
  testDir: "./e2e",
  // それでも残る失敗時の記録ファイル（画面の内容を含む）を、テスト後に必ず削除する。
  preserveOutput: "never",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  // HTMLレポートは操作の入力値（パスワードなど）を含むため使わない。
  reporter: "list",
  use: {
    baseURL,
    // これらも入力値や画面の内容を含むため、記録しない。
    trace: "off",
    screenshot: "off",
    video: "off",
  },
  projects: [
    { name: "desktop-chromium", use: { ...devices["Desktop Chrome"] } },
    // Parents mainly answer from smartphones (requirements 4.5).
    { name: "mobile-chromium", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: "npm run dev",
    url: baseURL,
    reuseExistingServer: !process.env.CI,
  },
});
