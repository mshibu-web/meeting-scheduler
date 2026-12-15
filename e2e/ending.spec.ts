import { getPurgeAt } from "../src/domain/datetime/expiry";
import { formatFullDate } from "../src/lib/format";
import { expect, test } from "./support/admin-test";
import { getCard } from "./support/event-settings";
import {
  createEventWithChildren,
  issueLink,
  openGuardian,
  openLink,
  startCollecting,
  UNAVAILABLE,
} from "./support/survey";

// 案件の中止（T19・F11）と、受付開始後の面談名の修正・回答締切の延長（requirements.md 3.3）。
// 確定後の終了は schedule.spec.ts、自動終了・削除（T20・E19・E20）は SQLテストで確かめる。

const GUARDIAN = {
  viewport: { width: 390, height: 844 },
  isMobile: false,
  hasTouch: false,
  userAgent: undefined,
};

test.beforeEach(({ isMobile }) => {
  test.skip(isMobile);
});

test("受付中の案件を中止すると、個別URLも開いている画面も使えなくなり、管理者だけが見られる", async ({
  page,
  browser,
  baseURL,
  admin,
  mark,
}) => {
  const title = `${mark} 中止`;
  const { eventId, childIds } = await createEventWithChildren(
    admin.client,
    title,
    ["山田 花子", "佐藤 太郎"],
  );
  const hanako = await issueLink(admin.client, eventId, childIds[0]!);
  const taro = await issueLink(admin.client, eventId, childIds[1]!);
  await startCollecting(admin.client, eventId);

  // 花子は回答済み、太郎は確認の画面まで進んで、送信していない。
  const guardian = await openGuardian(browser, { baseURL, ...GUARDIAN });
  const parent = await guardian.newPage();
  const parentOfTaro = await guardian.newPage();
  for (const [target, token] of [
    [parent, hanako],
    [parentOfTaro, taro],
  ] as const) {
    await openLink(target, token);
    await target.getByRole("button", { name: /^1月19日\(月\) 14:00/ }).click();
    await target.getByRole("button", { name: "確認へ" }).click();
  }
  await parent.getByRole("button", { name: "送信する" }).click();
  await expect(parent.getByText("回答を受け付けました")).toBeVisible();

  await page.goto(`/admin/${eventId}/schedule`);
  const section = page.getByRole("region", { name: "案件の中止" });
  const dialog = page.getByRole("dialog");
  const purgeDate = formatFullDate(getPurgeAt(new Date()));

  // キャンセルでは中止しない。
  await section.getByRole("button", { name: "案件を中止する" }).click();
  await expect(dialog).toHaveAccessibleName("この案件を中止しますか？");
  await expect(dialog).toContainText("すべての個別URLが使えなくなります。");
  await expect(dialog).toContainText(`個人情報は ${purgeDate} に自動で削除`);
  await expect(dialog).toContainText("元に戻すことはできません。");
  await expect(dialog).not.toContainText("まだ終わっていない面談");
  await dialog.getByRole("button", { name: "キャンセル" }).click();
  await parent.reload();
  await expect(parent.getByText("山田 花子さん")).toBeVisible();

  await section.getByRole("button", { name: "案件を中止する" }).click();
  await dialog.getByRole("button", { name: "中止する" }).click();
  const notice = page.getByTestId("ended-notice");
  await expect(notice).toContainText("この案件は終了しています。");
  await expect(notice).toContainText(purgeDate);
  await expect(section).toHaveCount(0);
  await expect(
    page.getByText("回答は「名簿・回答」で確認できます。"),
  ).toBeVisible();

  // 保護者：開いていた画面（Cookie）からの送信・再表示も、個別URLの開き直しもできない。
  await parentOfTaro.getByRole("button", { name: "送信する" }).click();
  await expect(
    parentOfTaro.getByRole("heading", { name: UNAVAILABLE }),
  ).toBeVisible();
  await parent.reload();
  await expect(
    parent.getByRole("heading", { name: UNAVAILABLE }),
  ).toBeVisible();
  await expect(parent.getByText("山田 花子")).toHaveCount(0);
  await openLink(parent, hanako);
  await expect(
    parent.getByRole("heading", { name: UNAVAILABLE }),
  ).toBeVisible();
  await guardian.close();

  // 管理者：回答は見られるが、変更の操作はない。
  await page.goto(`/admin/${eventId}/responses`);
  await expect(notice).toContainText(purgeDate);
  await expect(page.getByText("山田 花子").first()).toBeVisible();
  await expect(page.getByRole("button", { name: /を登録$/ })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "個別URL" })).toHaveCount(0);
  await page.goto(`/admin/${eventId}/settings`);
  await expect(
    page.getByText("この案件は「面談終了」のため、設定を変更できません。"),
  ).toBeVisible();
  await page.goto(`/admin/${eventId}/print`);
  await expect(
    page.getByText("日程を確定する前に終了したため、日程表はありません。"),
  ).toBeVisible();
  await page.goto("/admin");
  const card = getCard(page, title);
  await expect(card).toContainText("面談終了");
  await expect(card).toContainText(`個人情報の削除予定${purgeDate}`);
});

test("受付開始後に、回答締切を延長でき、面談名・クラス名を修正でき、保護者の画面に反映される", async ({
  page,
  browser,
  baseURL,
  admin,
  mark,
}) => {
  const title = `${mark} 個人面淡`;
  const { eventId, childIds } = await createEventWithChildren(
    admin.client,
    title,
    ["山田 花子"],
  );
  const token = await issueLink(admin.client, eventId, childIds[0]!);
  await startCollecting(admin.client, eventId);
  await page.goto(`/admin/${eventId}/settings`);

  // 締切の延長：今の締切（2099-01-12 17:00）以前と、最初の面談枠（1-19 14:00）以後にはできない。
  const deadline = page.getByRole("region", { name: "回答締切の延長" });
  const date = deadline.getByLabel("回答締切の日付", { exact: true });
  const hour = deadline.getByLabel("回答締切の時刻の時");
  const extend = deadline.getByRole("button", { name: "締切を延長" });
  await expect(deadline).toContainText("2099年1月12日(月) 17:00");
  await expect(extend).toBeDisabled();
  await hour.selectOption("16");
  await extend.click();
  await expect(deadline).toContainText(
    "今の回答締切より後の日時にしてください。",
  );
  await date.fill("2099-01-19");
  await hour.selectOption("14");
  await extend.click();
  await expect(deadline).toContainText(
    "回答締切は、最初の面談枠より前にしてください。",
  );
  await date.fill("2099-01-15");
  await hour.selectOption("18");
  await extend.click();
  await expect(deadline.getByText("回答締切を延長しました")).toBeVisible();
  await expect(deadline).toContainText(
    "今の回答締切は 2099年1月15日(木) 18:00",
  );
  await expect(extend).toBeDisabled();

  // 名前の修正
  const names = page.getByRole("region", { name: "面談名・クラス名の修正" });
  const save = names.getByRole("button", { name: "名前を保存" });
  await names.getByLabel("面談名").fill(" ");
  await save.click();
  await expect(names).toContainText("面談名を入力してください。");
  await names.getByLabel("面談名").fill(`${mark} 個人面談 `);
  await names.getByLabel("クラス名").fill("さくら組");
  await save.click();
  await expect(names.getByText("名前を保存しました")).toBeVisible();
  await expect(save).toBeDisabled();
  await page.reload();
  await expect(names.getByLabel("面談名")).toHaveValue(`${mark} 個人面談`);
  await expect(names.getByLabel("クラス名")).toHaveValue("さくら組");

  const guardian = await openGuardian(browser, { baseURL, ...GUARDIAN });
  const parent = await guardian.newPage();
  await openLink(parent, token);
  await expect(parent.getByRole("heading", { level: 1 })).toHaveText(
    `${mark} 個人面談`,
  );
  await expect(parent.getByText("2099年1月15日(木) 18:00")).toBeVisible();
  await guardian.close();
});
