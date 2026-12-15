// 実行: node --test scripts/
// クラウドには接続しない。SQLの実行は、記録するだけの偽物に置き換える。

import assert from "node:assert/strict";
import { test } from "node:test";
import { run } from "./seed-demo.mjs";

const DEMO_REF = "demodemodemodemodemo";
const DEV_REF = "devdevdevdevdevdevde";
const PROJECTS = [
  { id: DEMO_REF, name: "meeting-scheduler-demo" },
  { id: DEV_REF, name: "meeting-scheduler-dev" },
];

function runWith(args) {
  const executed = [];
  run(args, {
    projects: () => PROJECTS,
    execute: (ref, sql) => executed.push({ ref, sql }),
    log: () => {},
  });
  return executed;
}

test("デモ用プロジェクト以外（開発用・一覧にないID）では中止する", () => {
  for (const ref of [DEV_REF, "unknownunknownunknow"]) {
    assert.throws(() => runWith([ref, "--apply"]), /^Error: 中止/);
  }
});

test("使い方が違えば、何も実行しない", () => {
  for (const args of [
    [],
    ["--apply"],
    ["short", "--apply"],
    [`${DEMO_REF}\n--yes`, "--apply"],
    [DEMO_REF, "--yes"],
    [DEMO_REF, "--apply", "x"],
  ]) {
    assert.throws(() => runWith(args), /使い方/);
  }
});

test("--apply がなければ、確認だけを行う", () => {
  assert.deepEqual(runWith([DEMO_REF]), []);
});

test("確認済みの接続先に、宣言を加えたSQLを1回だけ実行する", () => {
  const executed = runWith([DEMO_REF, "--apply"]);
  assert.equal(executed.length, 1);
  assert.equal(executed[0].ref, DEMO_REF);
  assert.match(
    executed[0].sql,
    /^begin;\nset local meeting_scheduler\.target_project = 'meeting-scheduler-demo';$/m,
  );
  // 削除するのは、デモ用の案件だけ。
  assert.deepEqual(executed[0].sql.match(/^\s*delete from .*$/gm), [
    "  delete from public.events e where starts_with(e.title, '【デモ】');",
  ]);
});
