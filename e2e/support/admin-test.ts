import { randomUUID } from "node:crypto";
import { test as base, type BrowserContext } from "@playwright/test";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../../src/types/database.types";
import { getDevProject } from "./dev-project";
import { getTestAdmin } from "./test-admin";

type Cookies = Parameters<BrowserContext["addCookies"]>[0];
type AdminSession = { client: SupabaseClient<Database>; cookies: Cookies };

type TestFixtures = {
  /** テスト用の案件名に付ける印。この印がある案件は、テスト後に削除される。 */
  mark: string;
};
type WorkerFixtures = { admin: AdminSession };

/** 管理者A（テスト専用）でログインした状態から始めるテスト。 */
export const test = base.extend<TestFixtures, WorkerFixtures>({
  // ログイン回数の制限に達しないよう、実行プロセスごとに1回だけログインする。
  // ログイン状態はメモリ内だけで使い、ファイルに保存しない。
  admin: [
    async ({}, provide) => {
      await provide(await startAdminSession("A"));
    },
    { scope: "worker" },
  ],

  context: async ({ context, admin }, provide) => {
    await context.addCookies(admin.cookies);
    // Next.jsの開発用バッジがボタンに重なり、押せなくなるのを防ぐ（本番には出ない）。
    await context.addInitScript(() => {
      const style = new CSSStyleSheet();
      style.replaceSync("nextjs-portal { display: none }");
      document.adoptedStyleSheets.push(style);
    });
    await provide(context);
  },

  mark: async ({ admin }, provide) => {
    const mark = `[TEST:${randomUUID()}]`;
    await provide(mark);
    await deleteMarkedEvents(admin.client, mark);
  },
});

export { expect } from "@playwright/test";

/** テスト専用の管理者（A・B は別々の施設の役）でログインし、接続と Cookie を返す。 */
export async function startAdminSession(
  name: "A" | "B",
): Promise<AdminSession> {
  const { url, publishableKey } = getDevProject();
  const jar = new Map<string, string>();
  const client = createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (cookiesToSet) => {
        for (const { name, value } of cookiesToSet) jar.set(name, value);
      },
    },
  });
  const { error } = await client.auth.signInWithPassword(getTestAdmin(name));
  // 認証情報を表示しないよう、エラーコードだけを示す。
  if (error) throw new Error(`管理者${name}のログインに失敗: ${error.code}`);

  const cookies = [...jar].map(([name, value]) => ({
    name,
    value,
    domain: "localhost",
    path: "/",
    httpOnly: true,
    sameSite: "Lax" as const,
  }));
  return { client, cookies };
}

/** 1つのテストで作る案件の上限。超えていたら、想定外とみなして1件も削除しない。 */
const MAX_EVENTS_PER_TEST = 5;

/**
 * テスト用アカウントのもので、今回の印がある案件だけを削除する。
 * 受付開始後の案件も消せる、開発用DB専用の関数を使う（docs/test-cleanup.md）。
 */
async function deleteMarkedEvents(
  client: SupabaseClient<Database>,
  mark: string,
) {
  const { data, error } = await client
    .from("events")
    .select("id, title")
    .like("title", `${mark}%`);
  if (error) throw new Error(`テスト用の案件を確認できません: ${error.code}`);
  if (data.length === 0) return;

  if (data.length > MAX_EVENTS_PER_TEST) {
    throw new Error(`テスト用の案件が多すぎます: ${data.length}件`);
  }
  console.log(`テスト用の案件を削除します: ${data.length}件`);
  for (const { id } of data) {
    const result = await client.rpc("delete_test_event", {
      p_event_id: id,
      p_mark: mark,
    });
    if (result.error) {
      throw new Error(`テスト用の案件を削除できません: ${result.error.code}`);
    }
  }
}
