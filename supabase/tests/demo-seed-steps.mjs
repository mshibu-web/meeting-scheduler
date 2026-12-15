// デモ用のデータ（supabase/demo/seed.sql）を、PGliteで確かめる（run-pglite.mjs から呼ぶ）。
import { readFileSync } from "node:fs";

const OWNERS = [
  "00000000-0000-4000-8000-0000000000d1",
  "00000000-0000-4000-8000-0000000000d2",
];

/** 管理者ごとの案件の、状態・人数・回答数・割り当て数 */
const SUMMARY = `
  select e.owner_id as owner, e.status,
    e.answer_deadline <= now() as is_closed,
    (select count(*)::int from public.children c where c.event_id = e.id) as children,
    (select count(*)::int from public.responses r where r.event_id = e.id) as responses,
    (select count(*)::int from public.assignments a where a.event_id = e.id and a.choice_rank = 1) as first_choice
  from public.events e
  where starts_with(e.title, '【デモ】')
  order by e.owner_id, children`;

const EXPECTED = OWNERS.flatMap((owner) =>
  [
    ["confirmed", true, 10, 10, 10],
    ["collecting", false, 12, 7, 0],
    ["collecting", true, 25, 23, 0],
  ].map(([status, is_closed, children, responses, first_choice]) => ({
    owner,
    status,
    is_closed,
    children,
    responses,
    first_choice,
  })),
);

export async function runDemoSeedSteps({ db, projectDir, runStep }) {
  const seed = readFileSync(`${projectDir}/supabase/demo/seed.sql`, "utf8");
  const declared = seed.replace(
    /^begin;$/m,
    "begin;\nset local meeting_scheduler.target_project = 'meeting-scheduler-demo';",
  );
  const expectRejected = async (sql, message) => {
    try {
      await db.exec(sql);
    } catch (error) {
      await db.exec("rollback");
      if (error.message.includes(message)) return;
      throw error;
    }
    throw new Error(`拒否されませんでした: ${message}`);
  };

  await runStep(
    "デモ用データ：接続先の宣言・管理者がなければ中止する",
    async () => {
      await expectRejected(seed, "接続先が meeting-scheduler-demo だと");
      await expectRejected(declared, "管理者アカウントがありません");
    },
  );

  await runStep(
    "デモ用データ：入れ直しても同じ内容で、ほかの案件は残る",
    async () => {
      await db.exec(`insert into auth.users (id) values ('${OWNERS.join("'), ('")}');
      insert into public.events (owner_id, title, class_name, answer_deadline,
        meeting_minutes, buffer_minutes, max_choices, required_choices, auto_end_at)
      values ('${OWNERS[0]}', '自分で作った案件', 'テスト組', '2099-01-12T08:00:00Z', 15, 5, 1, 1, '2099-03-01');`);
      for (let count = 0; count < 2; count++) {
        await db.exec(declared);
        const { rows } = await db.query(SUMMARY);
        if (JSON.stringify(rows) !== JSON.stringify(EXPECTED)) {
          throw new Error(`内容が違います: ${JSON.stringify(rows, null, 1)}`);
        }
      }
      const { rows } = await db.query(
        "select count(*)::int as count from public.events where not starts_with(title, '【デモ】')",
      );
      if (rows[0].count !== 1) throw new Error("ほかの案件が消えました。");
    },
  );

  await db.exec("delete from public.events; delete from auth.users;");
}
