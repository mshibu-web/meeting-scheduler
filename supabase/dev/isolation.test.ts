import { globSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";

const DEV_ONLY = /delete_test_event|test_support|test_admins/;

// 開発用DBから自動生成する型には、設置後に関数名が載る（型だけなので害はない）。
const GENERATED = /database\.types\.ts$/;

test.each([
  ["マイグレーション", "supabase/migrations/**/*.sql"],
  ["アプリのコード", "src/**/*.{ts,tsx}"],
])("開発用DB専用の削除関数が、%sに混入していない", (_label, pattern) => {
  const files = globSync(pattern).filter((file) => !GENERATED.test(file));
  expect(files.length).toBeGreaterThan(0);
  expect(
    files.filter((file) => DEV_ONLY.test(readFileSync(file, "utf8"))),
  ).toEqual([]);
});
