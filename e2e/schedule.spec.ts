import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./support/admin-test";
import { createEvent, getCard } from "./support/event-settings";
import { CLOSED_EVENT_TIMEOUT, createClosedEvent } from "./support/schedule";
import { openGuardian, openLink, UNAVAILABLE } from "./support/survey";

// 日程調整・手動修正・確定・日程表・確定日時（F08〜F10・F16）。
// T12〜T17・E08〜E11・E16 と、2つの画面での同時操作（docs/design.md 9章）。
// 自動調整の計算そのもの（最大化・希望順位・抽選の公平性）は src/domain/scheduling の単体テストで確かめる。

test.beforeEach(({ isMobile }) => {
  // 管理者の画面はPCで確認する。保護者の画面は、各テストの中でスマホの幅で開く。
  test.skip(isMobile);
});

const row = (page: Page, time: string) =>
  page.getByTestId("schedule-row").filter({ hasText: `${time}〜` });

/** 変更のダイアログで、移る先の枠を選ぶ。 */
async function chooseTarget(dialog: Locator, time: string) {
  await dialog.getByRole("radio", { name: new RegExp(`${time}〜`) }).check();
}

test("締切後に調整を始め、手動で修正・入れ替えて確定し、日程表と保護者の画面に反映される", async ({
  page,
  browser,
  baseURL,
  admin,
  mark,
}) => {
  test.setTimeout(CLOSED_EVENT_TIMEOUT);
  const title = `${mark} 日程調整`;
  // 要件の調整例（花子・太郎・次郎）に、14:00 だけを希望する三郎と、未回答の四郎を加える。
  // 30分単位の希望時間帯が5つ（14:00〜16:30）で、枠は各時間帯に1つ（14:00・14:30・15:00・15:30・16:00）。
  const { eventId, tokens } = await createClosedEvent(
    admin.client,
    browser,
    baseURL,
    {
      title,
      windowCount: 5,
      maxChoices: 3,
      children: [
        { name: "山田 花子", choices: ["14:00", "14:30", "15:00"] },
        { name: "佐藤 太郎", choices: ["14:00", "14:30"] },
        { name: "鈴木 次郎", choices: ["14:30"] },
        { name: "田中 三郎", choices: ["14:00"] },
        { name: "高橋 四郎", choices: [] },
      ],
    },
  );

  // 締切後、保護者の画面は受付終了の表示になる。
  const guardian = await openGuardian(browser, {
    baseURL,
    viewport: { width: 390, height: 844 },
    isMobile: false,
    hasTouch: false,
    userAgent: undefined,
  });
  const parent = await guardian.newPage();
  await openLink(parent, tokens[0]!);
  await expect(
    parent.getByRole("heading", { name: "回答の受付は終了しました" }),
  ).toBeVisible();

  // 面談案件一覧から日程調整へ。未回答の人数を警告してから始める。
  await page.goto("/admin");
  await expect(
    getCard(page, title).getByRole("link", { name: "日程調整を始める" }),
  ).toHaveAttribute("href", `/admin/${eventId}/schedule`);
  await page.goto(`/admin/${eventId}/schedule`);
  await expect(
    page
      .getByRole("region", { name: "日程調整の開始" })
      .getByText("未回答の園児が 1人います。")
      .first(),
  ).toBeVisible();
  await page.getByRole("button", { name: "日程調整を始める" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "始める" })
    .click();

  // T12・T13・E08〜E10：3人が希望内に入り、花子は第3希望。
  // 14:00 は同点の太郎と三郎のうち、回答件数の多い太郎が入り、三郎と未回答の四郎は要個別調整。
  const summary = page.getByRole("region", { name: "調整の状況" });
  await expect(summary).toContainText("対象園児数5人");
  await expect(summary).toContainText("調整済み3人");
  await expect(summary).toContainText("要個別調整2人");
  await expect(summary).toContainText("空き枠2枠");
  await expect(summary).toContainText("調整済み 3／5人（60%）");
  await expect(summary.getByRole("progressbar")).toHaveAttribute(
    "aria-valuenow",
    "60",
  );
  await expect(row(page, "15:00")).toContainText("山田 花子第3希望");
  await expect(row(page, "14:30")).toContainText("鈴木 次郎第1希望");
  await expect(row(page, "14:00")).toContainText("佐藤 太郎第1希望");
  await expect(row(page, "15:30")).toContainText("空き");
  const attention = page.getByTestId("attention-child");
  await expect(attention).toHaveCount(2);
  await expect(attention.filter({ hasText: "高橋 四郎" })).toContainText(
    "未回答",
  );
  // 理由は今の割り当てから具体的に示す。
  const loser = attention.filter({ hasText: "田中 三郎" });
  await expect(loser).toContainText(
    "希望した時間帯の枠は、すべてほかの園児に割り当て済み",
  );
  await expect(
    attention
      .filter({ hasText: "高橋 四郎" })
      .getByRole("button", { name: /回答を見る/ }),
  ).toHaveCount(0);
  // 回答の内容（開閉式）：第1希望の 14:00 に、抽選で入った園児が第1希望で入っている。
  await loser.getByRole("button", { name: /回答を見る/ }).click();
  await expect(
    loser.getByRole("list", {
      name: "「田中 三郎」さんの希望時間帯と、今の割り当て",
    }),
  ).toContainText(
    "第1希望1月19日(月) 14:00〜14:3014:00〜14:15佐藤 太郎（第1希望）",
  );

  // 園児ごとの状況（初めは閉じている）：対象の5人全員と、その状況。
  const status = page.getByTestId("child-status");
  await expect(status.first()).toBeHidden();
  await page.getByText("園児ごとの状況（5人）").click();
  await expect(status).toHaveCount(5);
  await expect(status.filter({ hasText: "山田 花子" })).toContainText(
    "1月19日(月) 15:00〜15:15・第3希望",
  );
  await expect(status.filter({ hasText: "高橋 四郎" })).toContainText(
    "要個別調整（未回答）",
  );
  await page.getByText("園児ごとの状況（5人）").click();

  // E16：要個別調整の園児がいる間は確定できない。
  await expect(
    page.getByText(
      "面談日時が決まっていない園児が 2人いるため、確定できません。",
    ),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "日程を確定する" }),
  ).toHaveCount(0);

  // 希望外の日時は、保護者との合意を確認しないと変更できない。
  const dialog = page.getByRole("dialog");
  await page
    .getByRole("button", { name: "「高橋 四郎」に日時を割り当てる" })
    .click();
  await expect(dialog).toContainText(
    "未回答のため、希望の時間帯はありません。",
  );
  await chooseTarget(dialog, "15:30");
  await expect(
    dialog.getByRole("region", { name: "変更の内容" }),
  ).toContainText("なし（要個別調整）　→　1月19日(月) 15:30〜15:45（希望外）");
  const save = dialog.getByRole("button", { name: "変更する" });
  await expect(save).toBeDisabled();
  const agreement = dialog.getByLabel(
    "「高橋 四郎」さんの保護者と、この日時で合意済みです",
  );
  await agreement.check();
  // 移る先を変えたら、合意の確認もやり直す。
  await chooseTarget(dialog, "16:00");
  await expect(agreement).not.toBeChecked();
  await expect(save).toBeDisabled();
  await chooseTarget(dialog, "15:30");
  await agreement.check();
  await save.click();
  await expect(dialog).toBeHidden();
  await expect(row(page, "15:30")).toContainText("高橋 四郎希望外（手動）");
  await expect(summary).toContainText("希望外（手動）の割り当て 1人。");

  // 自動調整をやり直すと、手動の変更が置き換わることを警告する。
  await page.getByRole("button", { name: "自動調整をやり直す" }).click();
  await expect(dialog).toContainText("手動で変更した割り当て（1人分）");
  await dialog.getByRole("button", { name: "やり直す" }).click();
  await expect(dialog).toBeHidden();
  await expect(row(page, "15:30")).toContainText("空き");
  await expect(row(page, "15:00")).toContainText("山田 花子第3希望");

  // ドラッグ＆ドロップ：要個別調整の園児を埋まっている枠に落とすと、変えずに確認のダイアログを開き、
  // 元の園児が要個別調整になることを示す。キャンセルすれば何も変わらない。
  const shiro = attention
    .filter({ hasText: "高橋 四郎" })
    .getByText("高橋 四郎");
  // ドラッグの途中の表示を確かめるため、ドラッグの各段階のイベントを順に送る。
  const transfer = await page.evaluateHandle(() => new DataTransfer());
  await shiro.dispatchEvent("dragstart", { dataTransfer: transfer });
  // ドラッグ中は、落とせる枠と、落とすと何が起きるかを示す。
  await expect(row(page, "14:30")).toContainText(
    "ここに移動（今の園児は要個別調整に）",
  );
  await expect(row(page, "15:30")).toContainText("ここに移動");
  await row(page, "14:30").dispatchEvent("dragover", {
    dataTransfer: transfer,
  });
  await row(page, "14:30").dispatchEvent("drop", { dataTransfer: transfer });
  await shiro.dispatchEvent("dragend", { dataTransfer: transfer });
  // 移る先は決まっているため、選択肢を出さず、変更の内容と確認だけの画面にする。
  await expect(
    dialog.getByRole("heading", {
      name: "「高橋 四郎」さんの面談日時の変更を確認",
    }),
  ).toBeVisible();
  await expect(dialog.getByRole("radio")).toHaveCount(0);
  await expect(
    dialog.getByRole("region", { name: "変更の内容" }),
  ).toContainText("なし（要個別調整）　→　1月19日(月) 14:30〜14:45（希望外）");
  await expect(dialog).toContainText(
    "「鈴木 次郎」さんは面談日時がなくなり、要個別調整になります。",
  );
  await expect(save).toBeDisabled();
  await expect(
    dialog.getByLabel("「高橋 四郎」さんの保護者と、この日時で合意済みです"),
  ).not.toBeChecked();
  await dialog.getByRole("button", { name: "キャンセル" }).click();
  await expect(row(page, "14:30")).toContainText("鈴木 次郎第1希望");
  await expect(row(page, "14:30")).not.toContainText("ここに移動");

  // ボタンで開いた場合は、今までどおり移る先の選択肢を出す（埋まっている枠は入れ替えと示す）。
  await page
    .getByRole("button", { name: "「山田 花子」の面談日時を変更" })
    .click();
  await expect(
    dialog.getByRole("radio", {
      name: /第2希望.*14:30〜.*「鈴木 次郎」さんと入れ替え/,
    }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "キャンセル" }).click();
  await expect(dialog).toBeHidden();

  // T14：調整済みの園児同士を、ドラッグ＆ドロップで入れ替える。確認だけの画面で、
  // 双方の希望順位を示し、希望外になる相手の保護者との合意を求める。
  await row(page, "15:00").getByText("山田 花子").dragTo(row(page, "14:30"));
  await expect(dialog.getByRole("radio")).toHaveCount(0);
  const preview = dialog.getByRole("region", { name: "変更の内容" });
  await expect(preview).toContainText(
    "「山田 花子」さん1月19日(月) 15:00〜15:15（第3希望）　→　1月19日(月) 14:30〜14:45（第2希望）",
  );
  await expect(preview).toContainText(
    "「鈴木 次郎」さん1月19日(月) 14:30〜14:45（第1希望）　→　1月19日(月) 15:00〜15:15（希望外）",
  );
  await expect(save).toBeDisabled();
  await dialog
    .getByLabel("「鈴木 次郎」さんの保護者と、この日時で合意済みです")
    .check();
  await save.click();
  await expect(dialog).toBeHidden();
  await expect(row(page, "14:30")).toContainText("山田 花子第2希望（手動）");
  await expect(row(page, "15:00")).toContainText("鈴木 次郎希望外（手動）");

  // ドラッグ中の自動スクロール：画面の下端・上端に近づけるとスクロールし、
  // 端から離れたとき、ドラッグが終わったときに止まる。
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.evaluate(() => window.scrollTo(0, 0));
  const scrollY = () => page.evaluate(() => window.scrollY);
  /** ドラッグ中のブラウザと同じく、dragover を短い間隔で送り続ける。 */
  const dragOverAt = (edge: "top" | "middle" | "bottom", ms: number) =>
    page.evaluate(
      async ({ edge, ms }) => {
        const y = { top: 10, middle: 300, bottom: 590 }[edge];
        const end = performance.now() + ms;
        while (performance.now() < end) {
          document.body.dispatchEvent(
            new DragEvent("dragover", { bubbles: true, clientY: y }),
          );
          await new Promise((resolve) => setTimeout(resolve, 30));
        }
      },
      { edge, ms },
    );
  const scrolling = await page.evaluateHandle(() => new DataTransfer());
  await shiro.dispatchEvent("dragstart", { dataTransfer: scrolling });
  await dragOverAt("bottom", 600);
  const scrolledDown = await scrollY();
  expect(scrolledDown).toBeGreaterThan(100);
  // 端から離れると止まる。
  await dragOverAt("middle", 300);
  const stopped = await scrollY();
  await dragOverAt("middle", 300);
  expect(await scrollY()).toBe(stopped);
  // 上端では上へ戻る。
  await dragOverAt("top", 300);
  expect(await scrollY()).toBeLessThan(stopped);
  // 離れた枠（画面の下の方）に落としても、簡易確認のダイアログが開く。
  await dragOverAt("bottom", 1500);
  await row(page, "16:00").dispatchEvent("dragover", {
    dataTransfer: scrolling,
  });
  await row(page, "16:00").dispatchEvent("drop", { dataTransfer: scrolling });
  await shiro.dispatchEvent("dragend", { dataTransfer: scrolling });
  await expect(
    dialog.getByRole("heading", {
      name: "「高橋 四郎」さんの面談日時の変更を確認",
    }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "キャンセル" }).click();
  await expect(dialog).toBeHidden();
  // ドラッグが終わった後は、下端に近づけてもスクロールしない。
  const afterDrop = await scrollY();
  await dragOverAt("bottom", 300);
  expect(await scrollY()).toBe(afterDrop);
  await page.setViewportSize({ width: 1280, height: 720 });

  // E11・同時操作：別の画面で変更された後は、古い画面からの変更を断り、最新の内容を表示する。
  const other = await page.context().newPage();
  await other.goto(`/admin/${eventId}/schedule`);
  await page
    .getByRole("button", { name: "「高橋 四郎」に日時を割り当てる" })
    .click();
  await chooseTarget(dialog, "15:30");
  await dialog.getByRole("checkbox").check();
  await save.click();
  await expect(dialog).toBeHidden();

  const otherDialog = other.getByRole("dialog");
  await other
    .getByRole("button", { name: "「高橋 四郎」に日時を割り当てる" })
    .click();
  await chooseTarget(otherDialog, "16:00");
  await otherDialog.getByRole("checkbox").check();
  await otherDialog.getByRole("button", { name: "変更する" }).click();
  await expect(otherDialog.getByRole("alert")).toContainText(
    "ほかの画面で日程が変更されました",
  );
  await otherDialog.getByRole("button", { name: "キャンセル" }).click();
  await expect(row(other, "15:30")).toContainText("高橋 四郎");
  await expect(row(other, "16:00")).toContainText("空き");
  await other.close();

  // 残りの要個別調整の園児を割り当てると、確定できる。
  await page.reload();
  await page
    .getByTestId("attention-child")
    .getByRole("button", { name: /に日時を割り当てる/ })
    .click();
  await chooseTarget(dialog, "16:00");
  await dialog.getByRole("checkbox").check();
  await save.click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId("attention-child")).toHaveCount(0);

  // T15：確定すると、変更の操作がなくなる。
  await page.getByRole("button", { name: "日程を確定する" }).click();
  await expect(dialog).toContainText("確定した後は、日程を変更できません。");
  await dialog.getByRole("button", { name: "確定する" }).click();
  await expect(page.getByText("日程を確定しました。")).toBeVisible();
  await expect(page.getByRole("button", { name: /を変更$/ })).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "自動調整をやり直す" }),
  ).toHaveCount(0);
  await expect(row(page, "14:30")).toContainText("山田 花子第2希望（手動）");

  // T16：日程表は時刻と園児名だけで、希望順位は載せない。
  await page.getByRole("link", { name: "日程表を印刷する" }).click();
  await expect(page.getByRole("heading", { name: /日程表$/ })).toBeVisible();
  const table = page.getByRole("table");
  await expect(table.getByRole("row")).toHaveText([
    "時刻園児名",
    "14:00〜14:15佐藤 太郎",
    "14:30〜14:45山田 花子",
    "15:00〜15:15鈴木 次郎",
    "15:30〜15:45高橋 四郎",
    "16:00〜16:15田中 三郎",
  ]);
  // Next.js は移動前の画面を隠して保持するため、見えている文字だけを調べる。
  await expect(
    page.getByRole("main").getByText("希望").filter({ visible: true }),
  ).toHaveCount(0);
  await expect(page.getByRole("button", { name: "印刷する" })).toBeEnabled();
  // 一覧へ戻るリンクは、画面には出し、印刷には出さない。
  const backLink = page.getByRole("link", { name: "面談案件一覧に戻る" });
  await expect(backLink).toBeVisible();
  await page.emulateMedia({ media: "print" });
  await expect(backLink).toBeHidden();
  await expect(table).toBeVisible();
  await page.emulateMedia({ media: null });

  // T17：保護者には、自分の子どもの確定日時だけを表示する。
  await parent.reload();
  await expect(
    parent.getByRole("heading", { name: "面談日時が決まりました" }),
  ).toBeVisible();
  await expect(parent.getByText("14:30〜14:45")).toBeVisible();
  await expect(parent.getByRole("main")).not.toContainText("鈴木 次郎");
  await openLink(parent, tokens[2]!);
  await expect(parent.getByText("15:00〜15:15")).toBeVisible();
  await expect(parent.getByRole("main")).not.toContainText("山田 花子");

  // T19：面談を終了すると、確定日時を見ていた保護者の画面も、個別URLも使えなくなる。
  await page.goto(`/admin/${eventId}/schedule`);
  await page.getByRole("button", { name: "面談を終了する" }).click();
  await expect(dialog).toHaveAccessibleName("面談を終了しますか？");
  await expect(dialog).toContainText("まだ終わっていない面談が5件あります。");
  await dialog.getByRole("button", { name: "終了する" }).click();
  await expect(page.getByTestId("ended-notice")).toBeVisible();
  await parent.reload();
  await expect(
    parent.getByRole("heading", { name: UNAVAILABLE }),
  ).toBeVisible();
  await openLink(parent, tokens[0]!);
  await expect(
    parent.getByRole("heading", { name: UNAVAILABLE }),
  ).toBeVisible();
  await guardian.close();

  // 終了後も、管理者は日程と日程表を見られる（変更はできない）。
  await expect(row(page, "14:30")).toContainText("山田 花子第2希望（手動）");
  await expect(page.getByRole("button", { name: /を変更$/ })).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "面談を終了する" }),
  ).toHaveCount(0);
  await page.getByRole("link", { name: "日程表を印刷する" }).click();
  await expect(table.getByRole("row")).toHaveCount(6);
});

test("締切前は調整できず、確定前は日程表を出さない", async ({
  page,
  admin,
  mark,
}) => {
  const eventId = await createEvent(admin.client, `${mark} 締切前`);
  await page.goto(`/admin/${eventId}/responses`);
  await page.getByRole("link", { name: "日程調整" }).click();
  await expect(page).toHaveURL(`/admin/${eventId}/schedule`);
  await expect(
    page.getByText(
      "回答の受付を開始し、回答締切を過ぎてから、日程を調整できます。",
    ),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "日程調整を始める" }),
  ).toHaveCount(0);

  await page.goto(`/admin/${eventId}/print`);
  await expect(
    page.getByText("日程を確定すると、日程表を印刷できます。"),
  ).toBeVisible();
  await expect(page.getByRole("table")).toHaveCount(0);
});
