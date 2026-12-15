// 本物のログイン証でDBのAPIを直接呼び、画面を通さなくても権限が守られることを確認する。
// 架空の案件を1件作り、最後に必ず削除する（docs/design.md 13章「テストデータの安全策」）。

import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../src/types/database.types";
import { getDevProject } from "./support/dev-project";
import { getTestAdmin } from "./support/test-admin";

const TABLES = [
  "events",
  "event_days",
  "event_breaks",
  "choice_windows",
  "slots",
  "children",
  "responses",
  "response_choices",
  "assignments",
  "adjustment_runs",
] as const;

// 2099年の架空の日程
const SETTINGS = {
  class_name: "テスト組",
  answer_deadline: "2099-01-12T17:00:00+09:00",
  meeting_minutes: 15,
  buffer_minutes: 5,
  choice_window_minutes: 60,
  max_choices: 2,
  required_choices: 1,
  days: [
    { date: "2099-01-18", start_time: "14:00", end_time: "15:00", breaks: [] },
  ],
  windows: [
    {
      starts_at: "2099-01-18T14:00:00+09:00",
      ends_at: "2099-01-18T15:00:00+09:00",
      slots: [
        {
          starts_at: "2099-01-18T14:00:00+09:00",
          ends_at: "2099-01-18T14:15:00+09:00",
        },
      ],
    },
  ],
};

function connect() {
  const { url, publishableKey } = getDevProject();
  return createClient<Database>(url, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function connectAs(name: "A" | "B") {
  const client = connect();
  const { error } = await client.auth.signInWithPassword(getTestAdmin(name));
  // 認証情報を表示しないよう、エラーコードだけを示す。
  if (error) throw new Error(`管理者${name}のログインに失敗: ${error.code}`);
  return client;
}

// 画面の大きさとは無関係なため、1回だけ実行する。
test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chromium");
});

test("未ログインでは、どのテーブルも関数も使えない", async () => {
  const anon = connect();
  for (const table of TABLES) {
    const { error } = await anon.from(table).select("*").limit(1);
    expect(error?.code, table).toBe("42501");
  }
  const { error } = await anon.rpc("create_event", { p_settings: SETTINGS });
  expect(error?.code).toBe("42501");
});

test("公開用のキーがあっても、アカウントを自分で新規登録できない", async ({
  request,
}) => {
  // 実際には登録せず、認証サービスが公開している設定だけを読む。
  const { url, publishableKey } = getDevProject();
  const response = await request.get(`${url}/auth/v1/settings`, {
    headers: { apikey: publishableKey },
  });
  const { disable_signup, external } = await response.json();
  expect(disable_signup).toBe(true);
  const enabled = Object.keys(external).filter((name) => external[name]);
  expect(enabled).toEqual(["email"]);
});

test("テスト案件の削除関数は、本人の、印がある案件だけを削除する", async () => {
  const mark = `[TEST:${randomUUID()}]`;
  const otherMark = `[TEST:${randomUUID()}]`;
  const anon = connect();
  const a = await connectAs("A");
  const b = await connectAs("B");

  const createEvent = async (client: typeof a, title: string) => {
    const { data, error } = await client.rpc("create_event", {
      p_settings: { ...SETTINGS, title },
    });
    if (error) throw new Error(`テスト用の案件を作れません: ${error.code}`);
    return data;
  };
  const deleteAs = async (client: typeof a, id: string, givenMark = mark) => {
    const { error } = await client.rpc("delete_test_event", {
      p_event_id: id,
      p_mark: givenMark,
    });
    return error && (error.code === "42501" ? error.code : error.message);
  };
  const exists = async (client: typeof a, id: string) => {
    const { data } = await client.from("events").select("id").eq("id", id);
    return data?.length === 1;
  };

  const marked = await createEvent(a, `${mark} 削除の確認`);
  // 印が先頭にないため、この関数では消せない案件（準備中なので通常の削除で片付ける）
  const unmarked = await createEvent(a, `削除の確認 ${mark}`);
  try {
    const started = await a.rpc("start_collecting", { p_event_id: marked });
    expect(started.error?.code).toBeUndefined();

    expect(await deleteAs(anon, marked)).toBe("42501");
    expect(await deleteAs(b, marked)).toBe("not_found");
    expect(await deleteAs(a, marked, otherMark)).toBe("not_found");
    expect(await deleteAs(a, marked, "")).toBe("not_found");
    expect(await deleteAs(a, unmarked)).toBe("not_found");
    expect(await exists(a, marked)).toBe(true);
    expect(await exists(a, unmarked)).toBe(true);

    // 本来の削除ルールは変わらない：受付開始後は、通常の削除では消せない。
    const normal = await a.rpc("delete_event", { p_event_id: marked });
    expect(normal.error?.message).toBe("invalid_status");

    // 登録用テーブルは、APIからは存在も見えない。
    for (const client of [anon, a]) {
      const { error } = await client
        .schema("test_support" as "public")
        .from("events")
        .select("*");
      expect(error?.code).toBe("PGRST106");
    }
  } finally {
    const result = await deleteAs(a, marked);
    await a.rpc("delete_event", { p_event_id: unmarked });
    expect(result).toBeNull();
  }
  expect(await exists(a, marked)).toBe(false);
  expect(await exists(a, unmarked)).toBe(false);
});

test("別の施設の管理者は、案件を見ることも変えることもできない", async () => {
  const title = `[TEST:${randomUUID()}] 権限の確認`;
  const a = await connectAs("A");
  const b = await connectAs("B");
  const countEvents = async (client: typeof a) => {
    const { data, error } = await client
      .from("events")
      .select("id")
      .eq("title", title);
    expect(error?.code).toBeUndefined();
    return data?.length;
  };

  const { data: eventId, error: createError } = await a.rpc("create_event", {
    p_settings: { ...SETTINGS, title },
  });
  expect(createError?.code).toBeUndefined();
  if (!eventId) throw new Error("テスト用の案件を作れませんでした。");

  try {
    const added = await a.rpc("add_children", {
      p_event_id: eventId,
      p_names: ["テスト園児01"],
    });
    expect(added.error?.code).toBeUndefined();
    const { data: children } = await a
      .from("children")
      .select("id")
      .eq("event_id", eventId);
    const childId = children?.[0]?.id ?? "";
    const link = { child_id: childId, token_hash: "0".repeat(64) };

    await test.step("自分の案件は見える", async () => {
      expect(await countEvents(a)).toBe(1);
      // 登録順の番号も、自分の園児の分だけ読める。
      const { data, error } = await a
        .from("children")
        .select("registration_order")
        .eq("event_id", eventId);
      expect(error?.code).toBeUndefined();
      expect(data).toHaveLength(1);
      expect(data?.[0].registration_order).toEqual(expect.any(Number));
    });

    await test.step("別の施設の管理者には見えない", async () => {
      expect(await countEvents(b)).toBe(0);
      for (const table of TABLES.filter((name) => name !== "events")) {
        const { data, error } = await b
          .from(table)
          .select("event_id")
          .eq("event_id", eventId);
        expect(error?.code, table).toBeUndefined();
        expect(data?.length, table).toBe(0);
      }
    });

    await test.step("別の施設の管理者は、関数で操作できない", async () => {
      const attempts = [
        b.rpc("rename_event", {
          p_event_id: eventId,
          p_title: "x",
          p_class_name: "x",
        }),
        b.rpc("add_children", { p_event_id: eventId, p_names: ["x"] }),
        b.rpc("start_collecting", { p_event_id: eventId }),
        b.rpc("delete_event", { p_event_id: eventId }),
        b.rpc("delete_ended_event", { p_event_id: eventId }),
        b.rpc("issue_access_links", { p_event_id: eventId, p_links: [link] }),
        b.rpc("set_guide_template", {
          p_event_id: eventId,
          p_template: "{URL}",
        }),
        b.rpc("set_link_distributed", {
          p_child_id: childId,
          p_is_distributed: true,
        }),
      ];
      for (const { error } of await Promise.all(attempts)) {
        expect(error?.message).toBe("not_found");
      }
    });

    await test.step("自分の案件でも、終了する前は手動削除できない", async () => {
      const { error } = await a.rpc("delete_ended_event", {
        p_event_id: eventId,
      });
      expect(error?.message).toBe("invalid_status");
    });

    await test.step("個別URLは、自分の案件の対象の園児にだけ発行できる", async () => {
      // 別の管理者の案件（自分の園児を含めても発行できない）
      const other = await b.rpc("create_event", {
        p_settings: { ...SETTINGS, title: `${title} B` },
      });
      expect(other.error?.code).toBeUndefined();
      try {
        const intoOther = await b.rpc("issue_access_links", {
          p_event_id: other.data ?? "",
          p_links: [link],
        });
        expect(intoOther.error?.message).toBe("invalid_links");
      } finally {
        await b.rpc("delete_event", { p_event_id: other.data ?? "" });
      }

      // 対象外の園児には発行できない。
      await a.rpc("set_child_excluded", {
        p_child_id: childId,
        p_is_excluded: true,
      });
      const excluded = await a.rpc("issue_access_links", {
        p_event_id: eventId,
        p_links: [link],
      });
      expect(excluded.error?.message).toBe("invalid_links");
      await a.rpc("set_child_excluded", {
        p_child_id: childId,
        p_is_excluded: false,
      });
    });

    await test.step("自分の案件でも、テーブルには直接書き込めない", async () => {
      const attempts = [
        a.from("events").update({ title: "x" }).eq("id", eventId),
        a.from("events").delete().eq("id", eventId),
        a.from("children").insert({ event_id: eventId, name: "x" }),
        a.from("children").delete().eq("event_id", eventId),
        a.from("children").update({ name: "x" }).eq("event_id", eventId),
        a
          .from("access_links")
          .update({ revoked_at: null })
          .eq("event_id", eventId),
      ];
      for (const { error } of await Promise.all(attempts)) {
        expect(error?.code).toBe("42501");
      }
    });

    await test.step("個別URLの照合用データと、保護者用の関数は使えない", async () => {
      const links = await a.from("access_links").select("token_hash");
      expect(links.error?.code).toBe("42501");
      const survey = await a.rpc("get_survey", { p_token_hash: "x" });
      expect(survey.error?.code).toBe("42501");
    });
  } finally {
    // 削除するのは、テスト用アカウントのもので、今回の印がある案件だけ。
    console.log(`テスト用の案件を削除します: ${await countEvents(a)}件`);
    await a.rpc("delete_event", { p_event_id: eventId });
  }
  expect(await countEvents(a)).toBe(0);
});
