// 開発用DBで、終了した案件の手動削除と、毎日の自動終了・自動削除を、2つの接続から同時に実行する。
// 手順は docs/sql-testing.md。クラウドDBにテスト用の案件を一時的に作るため、事前承認が必要。
//
// - 接続先が meeting-scheduler-dev でなければ中止する。案件が1件でもあれば中止する。
// - --apply を付けなければ、接続先の確認だけを行い、何も実行しない。
// - 作った案件は、成功・失敗によらず最後に削除する。

import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { verifyTarget } from "./dev-cleanup.mjs";

const ROOT = join(import.meta.dirname, "..");
/** 先に始めた処理が、行をロックしたまま待つ秒数。後の処理は、この間に始まる。 */
const HOLD_SECONDS = 8;

const OWNER =
  "(select t.user_id from test_support.test_admins t order by t.user_id limit 1)";
const MAINTENANCE = "select private.run_daily_maintenance();";
const manualDelete = (eventId) => `
  select set_config('request.jwt.claims', json_build_object('sub', ${OWNER})::text, true);
  set local role authenticated;
  select public.delete_ended_event('${eventId}');
  reset role;`;

/**
 * 同時に実行する組み合わせ。target は、対象の案件の期限と終了日（何日前か）。
 * 後の処理のエラーは expectedError のとおり（null ならエラーなし）で、対象の案件は最後に残らない。
 */
export const CASES = [
  {
    label: "自動終了の処理中に、手動削除",
    target: { status: "confirmed", autoEnd: 1, ended: null },
    first: () => MAINTENANCE,
    second: manualDelete,
    expectedError: null,
  },
  {
    label: "手動削除の処理中に、自動終了",
    target: { status: "confirmed", autoEnd: 1, ended: null },
    first: manualDelete,
    second: () => MAINTENANCE,
    expectedError: null,
  },
  {
    label: "手動削除の処理中に、もう一度手動削除",
    target: { status: "ended", autoEnd: -10, ended: 1 },
    first: manualDelete,
    second: manualDelete,
    expectedError: "not_found",
  },
  {
    label: "自動削除の処理中に、手動削除",
    target: { status: "ended", autoEnd: -10, ended: 31 },
    first: () => MAINTENANCE,
    second: manualDelete,
    expectedError: "not_found",
  },
];

/** 対象の案件と、どの処理でも残るはずの案件を作る。 */
export function setupSql(mark, targetId, keptId, { status, autoEnd, ended }) {
  const row = (id, rowStatus, autoEndDays, endedDays) =>
    `('${id}'::uuid, ${OWNER}, '${mark}', 'テスト組', '${rowStatus}', timestamptz '2026-01-12T08:00:00Z',
      15, 5, 1, 1, 'seed', now() - interval '${autoEndDays} days', ${endedDays === null ? "null::timestamptz" : `now() - interval '${endedDays} days'`})`;
  return `begin;
do $$ begin
  if exists (select 1 from public.events) then raise exception 'events_must_be_empty'; end if;
end $$;
insert into public.events (id, owner_id, title, class_name, status, answer_deadline, meeting_minutes,
  buffer_minutes, max_choices, required_choices, lottery_seed, auto_end_at, ended_at)
values ${row(targetId, status, autoEnd, ended)},
  ${row(keptId, "ended", -10, 1)};
insert into public.children (event_id, name)
values ('${targetId}', 'テスト園児51'), ('${keptId}', 'テスト園児52');
commit;`;
}

/** 行をロックしたまま待つ、先の処理。 */
export const firstSql = (action, tag) => `/* ${tag} */ begin;
${action}
select pg_sleep(${HOLD_SECONDS}) as "${tag}";
commit;`;

/** エラーになるはずの処理を、そのエラーだけを受け止めて実行する（続けて、待たされたことを確かめるため）。 */
const expectError = (action, expected) => `do $$ begin
  begin
    execute $action$${action}$action$;
  exception when raise_exception then
    if sqlerrm <> '${expected}' then raise; end if;
    return;
  end;
  raise exception 'unexpected_success';
end $$;`;

/** 先の処理がロックしたのを確かめてから始め、結果と、待たされたことを確かめる、後の処理。 */
export const secondSql = (action, tag, expectedError) => `begin;
do $$
declare
  v_found boolean := false;
begin
  for i in 1..200 loop
    perform pg_stat_clear_snapshot();
    select exists (
      select 1 from pg_stat_activity a
      where a.wait_event = 'PgSleep' and a.pid <> pg_backend_pid() and a.query like '%' || '${tag}' || '%'
    ) into v_found;
    exit when v_found;
    perform pg_sleep(0.1);
  end loop;
  if not v_found then raise exception 'first_session_not_found'; end if;
  perform set_config('test.started_at', clock_timestamp()::text, true);
end $$;
${expectedError ? expectError(action, expectedError) : action}
do $$ begin
  if clock_timestamp() - current_setting('test.started_at')::timestamptz < interval '1 second' then
    raise exception 'did_not_wait';
  end if;
end $$;
commit;`;

const verifySql = (targetId, keptId) => `do $$ begin
  if exists (select 1 from public.events where id = '${targetId}')
    or exists (select 1 from public.children where event_id = '${targetId}')
  then raise exception 'target_remains'; end if;
  if (select count(*) from public.children where event_id = '${keptId}') <> 1
  then raise exception 'kept_event_is_missing'; end if;
end $$;`;

/** 今回作った案件だけを削除する（IDと印の両方が一致するもの）。 */
export const cleanupSql = (mark, ids) =>
  `delete from public.events where title = '${mark}' and id in (${ids.map((id) => `'${id}'`).join(", ")});`;

/** SQLを1つの接続で実行し、失敗したらエラーの文を返す。 */
async function execute(ref, sql) {
  const dir = mkdtempSync(join(tmpdir(), "concurrency-"));
  try {
    const file = join(dir, "query.sql");
    writeFileSync(file, sql);
    await promisify(execFile)(
      process.execPath,
      [
        join(ROOT, "node_modules/supabase/dist/supabase.js"),
        "db",
        "query",
        `--remote=${ref}`,
        "--yes",
        "-f",
        file,
      ],
      { cwd: ROOT },
    );
    return null;
  } catch (error) {
    return `${error.stdout ?? ""}${error.stderr ?? ""}` || error.message;
  } finally {
    rmSync(dir, { recursive: true });
  }
}

async function runCase(testCase, query) {
  const mark = `[TEST:${randomUUID()}] 同時実行`;
  const [targetId, keptId] = [randomUUID(), randomUUID()];
  const tag = `first_${randomUUID().replaceAll("-", "")}`;
  const mustSucceed = async (step, sql) => {
    const error = await query(sql);
    if (error) throw new Error(`${testCase.label}（${step}）\n${error}`);
  };
  await mustSucceed("準備", setupSql(mark, targetId, keptId, testCase.target));
  try {
    const [firstError, secondError] = await Promise.all([
      query(firstSql(testCase.first(targetId), tag)),
      query(secondSql(testCase.second(targetId), tag, testCase.expectedError)),
    ]);
    if (firstError) {
      throw new Error(`${testCase.label}（先の処理）\n${firstError}`);
    }
    if (secondError) {
      throw new Error(`${testCase.label}（後の処理）\n${secondError}`);
    }
    await mustSucceed("結果", verifySql(targetId, keptId));
  } finally {
    await mustSucceed("片付け", cleanupSql(mark, [targetId, keptId]));
  }
}

export async function run(args, { linkedProject, query, log }) {
  const [option, ...rest] = args;
  if (rest.length > 0 || (option !== undefined && option !== "--apply")) {
    throw new Error("使い方: node scripts/dev-concurrency.mjs [--apply]");
  }
  const ref = verifyTarget(linkedProject);
  log("接続先: meeting-scheduler-dev");
  if (option !== "--apply") {
    log("確認だけを行いました（--apply を付けると実行します）。");
    return;
  }
  for (const testCase of CASES) {
    await runCase(testCase, query ?? ((sql) => execute(ref, sql)));
    log(`成功: ${testCase.label}`);
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    await run(process.argv.slice(2), {
      linkedProject: JSON.parse(
        readFileSync(join(ROOT, "supabase/.temp/linked-project.json"), "utf8"),
      ),
      log: console.log,
    });
  } catch (error) {
    console.error(`失敗: ${error.message}`);
    process.exitCode = 1;
  }
}
