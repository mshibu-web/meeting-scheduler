// 実行: node --test scripts/
// クラウドには接続しない。SQLの実行は、記録するだけの偽物に置き換える。

import assert from "node:assert/strict";
import { test } from "node:test";
import { CASES, run } from "./dev-concurrency.mjs";

const DEV = { name: "meeting-scheduler-dev", ref: "abcdefghijklmnopqrst" };

/** respond は、SQLごとのエラーの文（成功なら null）を返す。 */
async function runWith(args, { linkedProject = DEV, respond } = {}) {
  const executed = [];
  const logs = [];
  let error = null;
  try {
    await run(args, {
      linkedProject,
      query: async (sql) => {
        executed.push(sql);
        return respond?.(sql) ?? null;
      },
      log: (line) => logs.push(line),
    });
  } catch (caught) {
    error = caught;
  }
  return { executed, logs, error };
}

test("開発用プロジェクト以外・--apply なし・使い方の誤りでは、何も実行しない", async () => {
  for (const [args, linkedProject] of [
    [["--apply"], { name: "meeting-scheduler", ref: DEV.ref }],
    [["--apply"], null],
    [[], DEV],
    [["--yes"], DEV],
    [["--apply", "x"], DEV],
  ]) {
    assert.deepEqual((await runWith(args, { linkedProject })).executed, []);
  }
});

test("途中で失敗しても、作った案件だけを片付けて止まる", async () => {
  const { executed, error } = await runWith(["--apply"], {
    respond: (sql) => (sql.includes("pg_sleep(8)") ? "ERROR: x" : null),
  });
  assert.match(error.message, /先の処理/);
  const cleanups = executed.filter((sql) => sql.startsWith("delete from"));
  assert.equal(cleanups.length, 1);
  assert.match(
    cleanups[0],
    /^delete from public\.events where title = '\[TEST:[0-9a-f-]{36}\] 同時実行' and id in \('[0-9a-f-]{36}', '[0-9a-f-]{36}'\);$/,
  );
});

test("準備で失敗したら（案件が残っているなど）、何も削除しない", async () => {
  const { executed, error } = await runWith(["--apply"], {
    respond: () => "ERROR: events_must_be_empty",
  });
  assert.match(error.message, /準備/);
  assert.equal(executed.length, 1);
});

test("後の処理が失敗したら（待たされなかったなど）、片付けて止まる", async () => {
  const { executed, error, logs } = await runWith(["--apply"], {
    respond: (sql) => (sql.includes("did_not_wait") ? "ERROR: x" : null),
  });
  assert.match(error.message, /後の処理/);
  assert.deepEqual(logs, ["接続先: meeting-scheduler-dev"]);
  assert.equal(
    executed.filter((sql) => sql.startsWith("delete from")).length,
    1,
  );
});

test("すべての組み合わせで、後の処理が待たされたことと、期待するエラーを確かめる", async () => {
  const { executed, error, logs } = await runWith(["--apply"]);
  assert.equal(error, null);
  assert.equal(logs.filter((line) => line.startsWith("成功")).length, 4);
  const seconds = executed.filter((sql) => sql.includes("did_not_wait"));
  assert.equal(seconds.length, 4);
  assert.deepEqual(
    seconds.map((sql) => sql.includes("sqlerrm <> 'not_found'")),
    CASES.map(({ expectedError }) => expectedError === "not_found"),
  );
});

test("どの組み合わせも、手動削除と自動処理のどちらかを含む", () => {
  assert.equal(CASES.length, 4);
  for (const { first, second } of CASES) {
    assert.match(first("x") + second("x"), /delete_ended_event/);
  }
});
