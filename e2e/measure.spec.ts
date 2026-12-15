import type { Page } from "@playwright/test";
import { expect, test } from "./support/admin-test";
import { createEvent } from "./support/event-settings";
import { getRow } from "./support/roster-table";
import { getNextDeadline, waitForServerTime } from "./support/schedule";
import { openGuardian } from "./support/survey";

// 架空の25人での通し確認と効果測定（requirements.md 8.7）。結果は docs/test-report.md に記録する。
// 締切を待つため10分ほどかかる。通常の E2E では実行せず、次のように指定したときだけ実行する。
//   MEASURE=1 npx playwright test e2e/measure.spec.ts --project=desktop-chromium
// 測るのは画面の応答を含む処理時間で、人が読む・考える・入力する時間は含まない。

const CHILD_COUNT = 25;
const MAX_CHOICES = 5;
/** 同時に回答する保護者の数 */
const GUARDIAN_COUNT = 5;
/** 締切までに、登録・発行・25人の回答を終えるための時間 */
const ANSWER_MARGIN = 4 * 60 * 1000;

const names = Array.from(
  { length: CHILD_COUNT },
  (_, i) => `テスト園児${String(i + 1).padStart(2, "0")}`,
);
const DATES = ["19", "20", "21", "22", "23"];

/** 遅い時刻ほど希望が集まるとみなした、架空の希望（毎回同じになる）。3〜5件。 */
function createChoices(childIndex: number) {
  let state = childIndex + 1;
  const random = () => {
    state = (state * 1664525 + 1013904223) % 2 ** 32;
    return state / 2 ** 32;
  };
  random();
  return DATES.flatMap((day) =>
    [14, 15, 16].map((hour) => ({
      day,
      time: `${hour}:00`,
      key: random() ** (1 / { 14: 1, 15: 2, 16: 4 }[hour]!),
    })),
  )
    .toSorted((a, b) => b.key - a.key)
    .slice(0, 3 + (childIndex % (MAX_CHOICES - 2)));
}

const results: string[] = [];
async function measure<T>(label: string, run: () => Promise<T>) {
  const startedAt = performance.now();
  const value = await run();
  results.push(
    `${label}: ${((performance.now() - startedAt) / 1000).toFixed(1)}秒`,
  );
  return value;
}

async function expectNoOverflow(page: Page, label: string) {
  for (const width of [390, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow, `${label} ${width}px`).toBeLessThanOrEqual(0);
  }
  await page.setViewportSize({ width: 1280, height: 900 });
}

test("25人の案件を、名簿の登録から終了まで通しで行い、時間と割り当ての結果を測る", async ({
  page,
  browser,
  baseURL,
  admin,
  mark,
  isMobile,
}) => {
  test.skip(!process.env.MEASURE || isMobile);
  test.setTimeout(20 * 60 * 1000);

  const deadline = getNextDeadline(ANSWER_MARGIN);
  const eventId = await createEvent(admin.client, `${mark} 効果測定`, {
    answer_deadline: deadline.toISOString(),
    max_choices: MAX_CHOICES,
    required_choices: 3,
    days: DATES.map((day) => ({
      date: `2099-01-${day}`,
      start_time: "14:00",
      end_time: "17:00",
      breaks: [],
    })),
  });

  await page.goto(`/admin/${eventId}/responses`);
  await page.getByLabel("園児名（1行に1人）").fill(names.join("\n"));
  await measure("名簿の登録（25人）", async () => {
    await page.getByRole("button", { name: "25人を登録" }).click();
    await expect(
      page.getByRole("heading", { name: "名簿（25人）" }),
    ).toBeVisible();
  });
  await measure("個別URLの一括発行（25人）", async () => {
    await page
      .getByRole("button", { name: "未発行の園児にURLを発行（25人）" })
      .click();
    await expect(getRow(page, names[24]!).locator("code")).toBeVisible();
  });
  // 個別URLはこのテストのメモリにだけ持ち、表示も記録もしない。
  const urls: string[] = [];
  for (const name of names) {
    urls.push((await getRow(page, name).locator("code").textContent()) ?? "");
  }
  expect(new Set(urls).size).toBe(CHILD_COUNT);
  await expectNoOverflow(page, "名簿");

  await page.goto(`/admin/${eventId}/settings`);
  await page.getByRole("button", { name: "回答受付を開始" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "開始する" }).click();
  await expect(page.getByText("回答の受付を開始しました")).toBeVisible();

  const answerTimes: number[] = [];
  const queue = urls.map((url, index) => ({ url, index }));
  await Promise.all(
    Array.from({ length: GUARDIAN_COUNT }, async () => {
      const guardian = await openGuardian(browser, {
        baseURL,
        viewport: { width: 390, height: 844 },
        isMobile: false,
        hasTouch: false,
        userAgent: undefined,
      });
      for (let next = queue.shift(); next; next = queue.shift()) {
        const parent = await guardian.newPage();
        const startedAt = performance.now();
        await parent.goto(next.url);
        for (const { day, time } of createChoices(next.index)) {
          await parent
            .getByRole("button", {
              name: new RegExp(`^1月${day}日\\(.\\) ${time}`),
            })
            .click();
        }
        await parent.getByRole("button", { name: "確認へ" }).click();
        await parent.getByRole("button", { name: "送信する" }).click();
        await expect(parent.getByText("回答を受け付けました")).toBeVisible();
        answerTimes.push((performance.now() - startedAt) / 1000);
        await parent.close();
      }
      await guardian.close();
    }),
  );
  const average = answerTimes.reduce((sum, time) => sum + time, 0) / 25;
  results.push(
    `保護者の回答（自動操作、5人同時）: 平均${average.toFixed(1)}秒、最大${Math.max(...answerTimes).toFixed(1)}秒`,
  );
  if (Date.now() >= deadline.getTime()) {
    throw new Error("締切までに回答を終えられませんでした。");
  }
  await page.goto(`/admin/${eventId}/responses`);
  await expectNoOverflow(page, "回答状況");
  await waitForServerTime(deadline);

  await page.goto(`/admin/${eventId}/schedule`);
  await page.getByRole("button", { name: "日程調整を始める" }).click();
  await measure("自動調整（開始から結果の表示まで）", async () => {
    await dialog.getByRole("button", { name: "始める" }).click();
    await expect(
      page.getByRole("region", { name: "調整の状況" }),
    ).toContainText("対象園児数25人");
  });
  await expectNoOverflow(page, "日程調整");

  // 割り当ての結果を、画面ではなくDBの内容から確かめる。
  const { data, error } = await admin.client
    .from("children")
    .select(
      "id, responses(response_choices(rank, window_id)), assignments(choice_rank, slots(id, window_id))",
    )
    .eq("event_id", eventId);
  expect(error).toBeNull();
  // 自動生成の型は配列としているが、1人に1件までのため、1件か null で返る。
  const children = data as unknown as {
    responses: { response_choices: { rank: number; window_id: string }[] };
    assignments: {
      choice_rank: number;
      slots: { id: string; window_id: string };
    } | null;
  }[];
  expect(children).toHaveLength(CHILD_COUNT);
  const assigned = children.flatMap((child) =>
    child.assignments ? [{ ...child.assignments, ...child.responses }] : [],
  );
  expect(new Set(assigned.map(({ slots }) => slots.id)).size).toBe(
    assigned.length,
  );
  for (const { choice_rank, slots, response_choices } of assigned) {
    expect(response_choices).toContainEqual({
      rank: choice_rank,
      window_id: slots.window_id,
    });
  }
  const first = assigned.filter(({ choice_rank }) => choice_rank === 1).length;
  const toRate = (count: number) => `${count}人（${(count / 25) * 100}%）`;
  results.push(
    `希望内での割り当て: ${toRate(assigned.length)}`,
    `第1希望への割り当て: ${toRate(first)}`,
    `要個別調整: ${CHILD_COUNT - assigned.length}人、重複: 0件、希望外: 0件`,
  );
  // この架空の希望では、全員を割り当てられる（確定まで続けるための前提）。
  expect(assigned).toHaveLength(CHILD_COUNT);

  await page.getByRole("button", { name: "日程を確定する" }).click();
  await measure("日程の確定", async () => {
    await dialog.getByRole("button", { name: "確定する" }).click();
    await expect(page.getByText("日程を確定しました。")).toBeVisible();
  });
  await measure("日程表の表示", async () => {
    await page.getByRole("link", { name: "日程表を印刷する" }).click();
    await expect(page.getByRole("heading", { name: /日程表$/ })).toBeVisible();
  });
  for (const name of names) {
    await expect(
      page.getByRole("main").getByText(name).filter({ visible: true }),
    ).toHaveCount(1);
  }
  await expectNoOverflow(page, "日程表");

  await page.goto(`/admin/${eventId}/schedule`);
  await page.getByRole("button", { name: "面談を終了する" }).click();
  await dialog.getByRole("button", { name: "終了する" }).click();
  await expect(page.getByTestId("ended-notice")).toBeVisible();
  console.log(`\n${results.join("\n")}`);
});
