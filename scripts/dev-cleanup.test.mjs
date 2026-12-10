// 実行: node --test scripts/
// クラウドには接続しない。SQLの実行は、記録するだけの偽物に置き換える。

import assert from "node:assert/strict";
import { test } from "node:test";
import { declareTarget, run, verifyTarget } from "./dev-cleanup.mjs";

const REF = "abcdefghijklmnopqrst";
const DEV = { name: "meeting-scheduler-dev", ref: REF };

function runWith(args, linkedProject = DEV) {
  const executed = [];
  run(args, {
    linkedProject,
    execute: (ref, sql) => executed.push({ ref, sql }),
    log: () => {},
  });
  return executed;
}

test("開発用プロジェクト以外では中止する", () => {
  for (const linked of [
    null,
    {},
    { name: "meeting-scheduler-dev" },
    { name: "meeting-scheduler", ref: REF },
    { name: "meeting-scheduler-dev2", ref: REF },
    { name: "meeting-scheduler-dev", ref: "short" },
    { name: "meeting-scheduler-dev", ref: `${REF}\n--yes` },
  ]) {
    assert.throws(() => verifyTarget(linked), /^Error: 中止/);
    for (const action of ["install", "uninstall", "test"]) {
      assert.throws(() => runWith([action, "--apply"], linked), /中止|null/);
    }
  }
});

test("--apply がなければ、何も実行しない", () => {
  for (const action of ["install", "uninstall", "test"]) {
    assert.deepEqual(runWith([action]), []);
  }
});

test("使い方が違えば、何も実行しない", () => {
  for (const args of [
    [],
    ["delete"],
    ["../install", "--apply"],
    ["--apply", "install"],
    ["install", "--yes"],
    ["install", "--apply", "x"],
  ]) {
    assert.throws(() => runWith(args), /使い方/);
  }
});

test("確認済みの接続先に、宣言を加えたSQLを1回だけ実行する", () => {
  for (const action of ["install", "uninstall", "test"]) {
    const executed = runWith([action, "--apply"]);
    assert.equal(executed.length, 1);
    assert.equal(executed[0].ref, REF);
    assert.match(
      executed[0].sql,
      /^begin;\nset local meeting_scheduler\.target_project = 'meeting-scheduler-dev';$/m,
    );
    assert.equal(
      executed[0].sql.includes("test_environment = 'on'"),
      action === "test",
    );
  }
});

test("テスト用のSQLは取り消しで終わり、確定しない", () => {
  const [{ sql }] = runWith(["test", "--apply"]);
  assert.match(sql.trimEnd(), /\nrollback;$/);
  assert.doesNotMatch(sql, /^\s*commit\b/im);
});

test("begin; のないSQLは拒否する", () => {
  assert.throws(() => declareTarget("select 1;", "install"), /begin/);
});
