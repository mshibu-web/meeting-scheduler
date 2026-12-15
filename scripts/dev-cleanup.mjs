// 開発用DBに、テスト案件を削除する関数を設置・撤去・テストする。
// 手順は docs/test-cleanup.md。クラウドDBを変更するため、事前承認が必要。
//
// - 接続先が meeting-scheduler-dev でなければ中止する。
// - --apply を付けなければ、接続先の確認だけを行い、何も実行しない。
// - .env 系のファイルは読まない。

import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const PROJECT_NAME = "meeting-scheduler-dev";
const ROOT = join(import.meta.dirname, "..");

const ACTIONS = new Map([
  ["install", "install.sql"],
  ["uninstall", "uninstall.sql"],
  ["test", "delete-test-event.test.sql"],
]);

/** 接続先が開発用プロジェクトであることを確かめ、プロジェクトのIDを返す。 */
export function verifyTarget(linkedProject) {
  const { name, ref } = linkedProject ?? {};
  if (name !== PROJECT_NAME || !/^[a-z]{20}$/.test(ref ?? "")) {
    throw new Error(`中止: 接続先が ${PROJECT_NAME} だと確認できません。`);
  }
  return ref;
}

/** SQLの先頭に、接続先を確認済みであることの宣言を加える（その処理の中でだけ有効）。 */
export function declareTarget(sql, action) {
  const declaration = [
    "begin;",
    `set local meeting_scheduler.target_project = '${PROJECT_NAME}';`,
    ...(action === "test"
      ? ["set local meeting_scheduler.test_environment = 'on';"]
      : []),
  ].join("\n");
  const declared = sql.replace(/^begin;$/m, declaration);
  if (declared === sql) throw new Error("中止: SQLに begin; がありません。");
  return declared;
}

/** 指定した接続先で、SQLを実行する（接続先の確認は、呼び出し側で済ませておく）。 */
export function executeSql(ref, sql) {
  const dir = mkdtempSync(join(tmpdir(), "test-cleanup-"));
  try {
    const file = join(dir, "query.sql");
    writeFileSync(file, sql);
    execFileSync(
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
      { cwd: ROOT, stdio: "inherit" },
    );
  } finally {
    rmSync(dir, { recursive: true });
  }
}

export function run(args, { linkedProject, execute = executeSql, log }) {
  const [action, option, ...rest] = args;
  const fileName = ACTIONS.get(action);
  if (
    !fileName ||
    rest.length > 0 ||
    (option !== undefined && option !== "--apply")
  ) {
    throw new Error(
      "使い方: node scripts/dev-cleanup.mjs <install|uninstall|test> [--apply]",
    );
  }
  const ref = verifyTarget(linkedProject);
  const sql = declareTarget(
    readFileSync(join(ROOT, "supabase/dev", fileName), "utf8"),
    action,
  );

  log(`接続先: ${PROJECT_NAME}`);
  log(`実行するSQL: supabase/dev/${fileName}`);
  if (option !== "--apply") {
    log("確認だけを行いました（--apply を付けると実行します）。");
    return;
  }
  execute(ref, sql);
  log("完了しました。");
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    run(process.argv.slice(2), {
      linkedProject: JSON.parse(
        readFileSync(join(ROOT, "supabase/.temp/linked-project.json"), "utf8"),
      ),
      log: console.log,
    });
  } catch (error) {
    console.error(
      error.message.startsWith("中止") || error.message.startsWith("使い方")
        ? error.message
        : "失敗しました。上の表示を確認してください。",
    );
    process.exitCode = 1;
  }
}
