// マイグレーションとSQLテストを、PC内だけで動くPostgreSQL（PGlite）で実行する。
// クラウドDBには接続しない。使い方は docs/sql-testing.md を参照。
//
// PGliteはこのプロジェクトの依存関係に含まれないため、一時フォルダにコピーして実行する。
import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { runDemoSeedSteps } from "./demo-seed-steps.mjs";
import { runTestCleanupSteps } from "./test-cleanup-steps.mjs";

const projectDir = process.argv[2];
if (!projectDir) {
  console.error("使い方: node run-pglite.mjs <プロジェクトのフォルダ>");
  process.exit(1);
}

// Supabaseの初期状態の簡易的な再現。緩い初期権限も再現し、取り消し漏れを見つける。
const SUPABASE_SETUP = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema extensions;
  create schema auth;
  grant usage on schema public, extensions, auth to anon, authenticated, service_role;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', '')::uuid
  $$;
  alter default privileges in schema public
    grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public
    grant all on functions to anon, authenticated, service_role;

  create function public.rls_auto_enable() returns event_trigger
  language plpgsql security definer set search_path = pg_catalog as $$
  declare
    cmd record;
  begin
    for cmd in
      select * from pg_event_trigger_ddl_commands()
      where object_type = 'table' and schema_name = 'public'
    loop
      execute format('alter table %s enable row level security', cmd.objid::regclass);
    end loop;
  end
  $$;
  create event trigger ensure_rls on ddl_command_end
    when tag in ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
    execute function public.rls_auto_enable();
`;

// PGliteには pg_cron がないため、登録の内容だけを確かめられる同じ形の表と関数で代える。
// 実際に決まった時刻に動くことは、開発用DBで確かめる（docs/sql-testing.md）。
const CREATE_CRON =
  "create extension if not exists pg_cron with schema pg_catalog;";
const CRON_STUB = `
  create schema cron;
  create table cron.job (jobname text primary key, schedule text, command text, active boolean default true);
  create table cron.job_run_details (start_time timestamptz, end_time timestamptz);
  create function cron.schedule(p_name text, p_schedule text, p_command text) returns void language sql as $$
    insert into cron.job (jobname, schedule, command) values (p_name, p_schedule, p_command)
    on conflict (jobname) do update set schedule = excluded.schedule, command = excluded.command
  $$;
`;

function readSqlFiles(folder) {
  const dir = `${projectDir}/supabase/${folder}`;
  return readdirSync(dir)
    .filter((name) => name.endsWith(".sql"))
    .sort()
    .map((name) => ({ name, sql: readFileSync(`${dir}/${name}`, "utf8") }));
}

async function runStep(label, action) {
  try {
    await action();
    console.log(`成功: ${label}`);
  } catch (error) {
    console.error(`失敗: ${label}\n${error.message}\n${error.where ?? ""}`);
    process.exit(1);
  }
}

const db = new PGlite({ extensions: { btree_gist } });
console.log((await db.query("show server_version")).rows[0].server_version);

await runStep("Supabaseの初期状態の再現", () => db.exec(SUPABASE_SETUP));
for (const { name, sql } of readSqlFiles("migrations")) {
  const runnable = sql.replace(CREATE_CRON, () => CRON_STUB);
  await runStep(name, () => db.exec(`begin;\n${runnable}\ncommit;`));
}

// テスト専用の環境だと宣言する。宣言がなければ、テストは中止される。
await db.exec("set meeting_scheduler.test_environment = 'on'");
async function runSqlTests(note = "") {
  for (const { name, sql } of readSqlFiles("tests")) {
    await runStep(name + note, () => db.exec(sql));
  }
}
await runSqlTests();

// 開発用DB専用の削除関数。撤去した後も、元のテストがすべて成功することを確かめる。
await runTestCleanupSteps({ db, projectDir, runStep });
await runSqlTests("（撤去後）");

// デモ用DB専用の、架空のデータ。
await runDemoSeedSteps({ db, projectDir, runStep });

await runStep("テストのデータが残っていないこと", async () => {
  const { rows } = await db.query(
    "select (select count(*) from public.events) + (select count(*) from auth.users) as count",
  );
  if (Number(rows[0].count) !== 0) throw new Error("データが残っています。");
});
