// 日程調整のE2Eで使う部品。回答締切を過ぎた受付中の案件を、本番と同じ仕組みだけで作る。
// 回答締切は5分単位でしか設定できず、DBへの書き込みもDB関数だけのため、
// 締切を「次の5分の区切り」にした案件を作り、回答してから締切まで待つ（docs/design.md 13章）。
import type { Browser } from "@playwright/test";
import { expect } from "./admin-test";
import { getDevProject } from "./dev-project";
import {
  type Admin,
  createEventWithChildren,
  issueLink,
  openGuardian,
  openLink,
  startCollecting,
} from "./survey";

const FIVE_MINUTES = 5 * 60 * 1000;
/** 締切までに、案件を作って回答する時間 */
const SETUP_MARGIN = 90 * 1000;

/** 締切までの待ち時間も含めた、テストの制限時間 */
export const CLOSED_EVENT_TIMEOUT = 10 * 60 * 1000;

/** 2099-01-19（月）14:00 から、15分＋準備5分の枠を count 個。 */
export function slotTimes(count: number) {
  return Array.from({ length: count }, (_, index) => {
    const start = 14 * 60 + index * 20;
    const time = (minutes: number) =>
      `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
    return { start: time(start), end: time(start + 15) };
  });
}

type ClosedEventOptions = {
  title: string;
  /** 園児の名前と、希望する枠の開始時刻（第1希望から順。空なら未回答） */
  children: { name: string; choices: string[] }[];
  slotCount: number;
  maxChoices: number;
};

/**
 * 回答締切を過ぎた受付中の案件を作る。保護者の画面から回答した後、締切まで待つ。
 * 園児のIDと個別URLのトークン（名前の順）を返す。
 */
export async function createClosedEvent(
  admin: Admin,
  browser: Browser,
  baseURL: string | undefined,
  options: ClosedEventOptions,
) {
  const deadline = new Date(
    Math.ceil((Date.now() + SETUP_MARGIN) / FIVE_MINUTES) * FIVE_MINUTES,
  );
  const times = slotTimes(options.slotCount);
  const { eventId, childIds } = await createEventWithChildren(
    admin,
    options.title,
    options.children.map((child) => child.name),
    {
      answer_deadline: deadline.toISOString(),
      max_choices: options.maxChoices,
      days: [
        {
          date: "2099-01-19",
          start_time: times[0]!.start,
          end_time: times.at(-1)!.end,
          breaks: [],
        },
      ],
      slots: times.map(({ start, end }) => ({
        starts_at: `2099-01-19T${start}:00+09:00`,
        ends_at: `2099-01-19T${end}:00+09:00`,
      })),
    },
  );
  const tokens = await Promise.all(
    childIds.map((childId) => issueLink(admin, eventId, childId)),
  );
  await startCollecting(admin, eventId);

  const guardian = await openGuardian(browser, {
    baseURL,
    viewport: { width: 390, height: 844 },
    isMobile: false,
    hasTouch: false,
    userAgent: undefined,
  });
  const page = await guardian.newPage();
  for (const [index, child] of options.children.entries()) {
    if (child.choices.length === 0) continue;
    await openLink(page, tokens[index]!);
    for (const time of child.choices) {
      await page
        .getByRole("button", { name: new RegExp(`^1月19日\\(月\\) ${time}`) })
        .click();
    }
    await page.getByRole("button", { name: "確認へ" }).click();
    await page.getByRole("button", { name: "送信する" }).click();
    await expect(page.getByText("回答を受け付けました")).toBeVisible();
  }
  await guardian.close();

  if (Date.now() >= deadline.getTime()) {
    throw new Error("締切までに回答を終えられませんでした。");
  }
  await waitForServerTime(deadline);
  return { eventId, childIds, tokens };
}

/**
 * 締切の判定はDBの時刻で行うため、このPCの時計ではなく、DBのサーバーの時刻で待つ
 * （PCの時計は数秒ずれることがある）。時刻は応答の Date ヘッダー（秒単位、切り捨て）で知る。
 */
async function waitForServerTime(deadline: Date) {
  const { url } = getDevProject();
  for (;;) {
    const response = await fetch(`${url}/rest/v1/`, { method: "HEAD" });
    const serverNow = new Date(response.headers.get("date") ?? 0).getTime();
    const remaining = deadline.getTime() - serverNow;
    if (remaining < 0) return;
    await new Promise((resolve) =>
      setTimeout(resolve, Math.min(remaining + 1000, 30_000)),
    );
  }
}
