// 開発用DB専用の削除関数（supabase/dev/）の設置・テスト・撤去を、PGliteで確かめる。
import { readFileSync } from "node:fs";

const NORMAL_ADMIN = "00000000-0000-4000-8000-0000000000d1";
const TEST_ADMIN_A = "00000000-0000-4000-8000-0000000000d2";
const TEST_ADMIN_B = "00000000-0000-4000-8000-0000000000d3";

// 設置の前後で比べる、DBの構造・権限・データ
const SNAPSHOT = `
  select json_build_object(
    'schemas', (select json_agg(json_build_array(n.nspname, n.nspacl::text) order by n.nspname)
      from pg_namespace n where n.nspname !~ '^pg_(temp|toast)'),
    'functions', (select json_agg(json_build_array(p.oid::regprocedure::text, p.proacl::text,
        p.prosecdef, p.proconfig::text, md5(p.prosrc)) order by p.oid::regprocedure::text)
      from pg_proc p where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace)),
    'tables', (select json_agg(json_build_array(c.oid::regclass::text, c.relacl::text,
        c.relrowsecurity) order by c.oid::regclass::text)
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname !~ '^(pg_|information_schema)' and c.relkind = 'r'),
    'policies', (select json_agg(p order by p.tablename, p.policyname) from pg_policies p),
    'users', (select json_agg(u order by u.id) from auth.users u),
    'events', (select json_agg(e order by e.id) from public.events e)
  )::text as snapshot
`;

export async function runTestCleanupSteps({ db, projectDir, runStep }) {
  const read = (path) => readFileSync(`${projectDir}/supabase/${path}`, "utf8");
  const installSql = read("dev/install.sql");
  const uninstallSql = read("dev/uninstall.sql");
  const snapshot = async () => (await db.query(SNAPSHOT)).rows[0].snapshot;
  const declare = () =>
    db.exec("set meeting_scheduler.target_project = 'meeting-scheduler-dev'");

  async function expectUnchanged(before) {
    if ((await snapshot()) !== before) {
      throw new Error("DBの構造・権限・データが変わっています。");
    }
  }

  // 中止されて、何も変わらないことを確かめる。
  async function expectAbort(sql, message) {
    const before = await snapshot();
    let error;
    try {
      await db.exec(sql);
    } catch (caught) {
      error = caught;
    }
    await db.exec("rollback");
    if (!error?.message.includes(message)) {
      throw new Error(`「${message}」で中止されません: ${error?.message}`);
    }
    await expectUnchanged(before);
  }

  const addEvent = (owner, title) =>
    db.query(
      `insert into public.events (owner_id, title, class_name, answer_deadline, meeting_minutes,
         buffer_minutes, max_choices, required_choices, auto_end_at)
       values ($1, $2, 'テスト組', '2099-01-12T08:00:00Z', 15, 5, 1, 1, '2099-02-17T15:00:00Z')`,
      [owner, title],
    );

  await db.query(
    "insert into auth.users (id, email) values ($1, 'admin@example.com'), ($2, 'test-admin-a@example.com')",
    [NORMAL_ADMIN, TEST_ADMIN_A],
  );
  // 印が付いていても、通常の管理者の案件は影響を受けない。
  await addEvent(NORMAL_ADMIN, "個人面談");
  await addEvent(NORMAL_ADMIN, "[TEST:通常の管理者の案件]");

  await runStep("設置：接続先の宣言がなければ中止", () =>
    expectAbort(installSql, "接続先が"),
  );
  await runStep("撤去：接続先の宣言がなければ中止", () =>
    expectAbort(uninstallSql, "接続先が"),
  );
  await declare();
  await runStep("設置：テスト用アカウントが1つなら中止", () =>
    expectAbort(installSql, "テスト用アカウントが2つ"),
  );
  await db.query(
    "insert into auth.users (id, email) values ($1, 'test-admin-b@example.com')",
    [TEST_ADMIN_B],
  );
  const before = await snapshot();

  await runStep("撤去：設置前に実行しても何も変わらない", async () => {
    await db.exec(uninstallSql);
    await expectUnchanged(before);
  });
  await runStep("設置", async () => {
    await db.exec(installSql);
    const { rows } = await db.query(
      "select user_id from test_support.test_admins order by user_id",
    );
    const ids = rows.map((row) => row.user_id).join();
    if (ids !== `${TEST_ADMIN_A},${TEST_ADMIN_B}`) {
      throw new Error("登録されたアカウントが違います。");
    }
  });
  await runStep("設置：2回目は中止", () =>
    expectAbort(installSql, "already exists"),
  );
  await runStep("delete-test-event.test.sql", async () => {
    const installed = await snapshot();
    await db.exec(read("dev/delete-test-event.test.sql"));
    await expectUnchanged(installed);
  });

  await runStep("撤去：テスト案件が残っていれば中止", async () => {
    await addEvent(TEST_ADMIN_A, "[TEST:消し残し]");
    await expectAbort(uninstallSql, "テスト案件が残っています");
    await db.query("delete from public.events where owner_id = $1", [
      TEST_ADMIN_A,
    ]);
  });
  await runStep("撤去：想定外のものがあれば中止", async () => {
    await db.exec("create table test_support.unexpected (id integer)");
    await expectAbort(uninstallSql, "cannot drop schema");
    await db.exec("drop table test_support.unexpected");
  });
  await runStep("撤去：設置前の状態に完全に戻る", async () => {
    await db.exec(uninstallSql);
    await expectUnchanged(before);
  });
  await runStep("撤去：2回目も何も変わらない", async () => {
    await db.exec(uninstallSql);
    await expectUnchanged(before);
  });

  const ids = [NORMAL_ADMIN, TEST_ADMIN_A, TEST_ADMIN_B];
  await db.query("delete from public.events where owner_id = any($1)", [ids]);
  await db.query("delete from auth.users where id = any($1)", [ids]);
}
