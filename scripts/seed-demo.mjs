// デモ用DBに、架空のデモデータを入れ直す。手順は docs/deployment.md の段階2。
// クラウドDBを変更するため、事前承認が必要。
//
// - 指定したIDのプロジェクトの名前が meeting-scheduler-demo でなければ中止する。
// - --apply を付けなければ、接続先の確認だけを行い、何も実行しない。
// - .env 系のファイルは読まない。

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { executeSql } from "./dev-cleanup.mjs";

const PROJECT_NAME = "meeting-scheduler-demo";
const ROOT = join(import.meta.dirname, "..");

/** ログイン中のアカウントのプロジェクトの一覧。 */
function listProjects() {
  const output = execFileSync(
    process.execPath,
    [
      join(ROOT, "node_modules/supabase/dist/supabase.js"),
      "projects",
      "list",
      "-o",
      "json",
    ],
    { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
  );
  const result = JSON.parse(output);
  return Array.isArray(result) ? result : result.projects;
}

export function run(
  args,
  { projects = listProjects, execute = executeSql, log },
) {
  const [ref, option, ...rest] = args;
  if (
    !/^[a-z]{20}$/.test(ref ?? "") ||
    rest.length > 0 ||
    (option !== undefined && option !== "--apply")
  ) {
    throw new Error(
      "使い方: node scripts/seed-demo.mjs <デモ用プロジェクトのID> [--apply]",
    );
  }
  const project = projects().find(({ id }) => id === ref);
  if (project?.name !== PROJECT_NAME) {
    throw new Error(`中止: 接続先が ${PROJECT_NAME} だと確認できません。`);
  }
  log(`接続先: ${PROJECT_NAME}`);
  if (option !== "--apply") {
    log("確認だけを行いました（--apply を付けると実行します）。");
    return;
  }
  const sql = readFileSync(join(ROOT, "supabase/demo/seed.sql"), "utf8");
  execute(
    ref,
    sql.replace(
      /^begin;$/m,
      `begin;\nset local meeting_scheduler.target_project = '${PROJECT_NAME}';`,
    ),
  );
  log("完了しました。");
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    run(process.argv.slice(2), { log: console.log });
  } catch (error) {
    console.error(
      error.message.startsWith("中止") || error.message.startsWith("使い方")
        ? error.message
        : "失敗しました。上の表示を確認してください。",
    );
    process.exitCode = 1;
  }
}
