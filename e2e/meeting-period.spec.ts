// 面談期間を変えたときの、実施日の更新（計算の細かな条件は period.test.ts で確認する）。
import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./support/admin-test";
import {
  fillBasicSettings,
  getCard,
  getField,
  getSummary,
  getTimeline,
  reflectPeriod,
  selectTime,
} from "./support/event-settings";

const getDay = (page: Page, date: string) =>
  page.getByRole("group", { name: new RegExp(`^実施日\\d+\\s+${date}`) });
const getDays = (page: Page) => page.getByRole("group", { name: /^実施日\d/ });
const getReflectButton = (page: Page) =>
  page.getByRole("button", { name: "実施日を反映" });
const UNREFLECTED = "変更した面談期間・時間帯は、まだ反映されていません";

test.beforeEach(({ isMobile }) => {
  test.skip(isMobile);
});

// 2099-01-19は月曜日、24・25日は土日
test("期間の延長・短縮・再反映で、残る日の設定を保ったまま実施日を更新する", async ({
  page,
}) => {
  await page.goto("/admin/new");
  await getField(page, "対象人数").fill("20");
  await reflectPeriod(page, "2099-01-19", "2099-01-20");
  await expect(getDays(page)).toHaveCount(2);
  const summary = getSummary(page);
  await expect(summary).toContainText("18枠");
  await expect(summary).toContainText("2枠足りません");

  const monday = getDay(page, "1月19日");
  await selectTime(monday, "終了", "15:00");
  await monday.getByRole("button", { name: "除外時間を追加" }).click();
  await selectTime(monday, "除外時間1の開始", "14:15");
  await selectTime(monday, "除外時間1の終了", "14:30");
  const customized = ["14:00", "14:30", "除外 14:15〜14:30"];
  await expect(getTimeline(monday)).toHaveText(customized);

  // 延長：前後に増え、設定した日はそのまま。確認は出ない
  await reflectPeriod(page, "2099-01-16", "2099-01-21");
  await expect(getDays(page)).toHaveCount(4); // 16（金）・19・20・21
  await expect(getTimeline(monday)).toHaveText(customized);
  await expect(summary).toContainText("29枠");
  await expect(summary).toContainText("人数分の枠があります");

  // 同じ期間：何も変わらず、エラーも出ない
  await getReflectButton(page).click();
  await expect(getDays(page)).toHaveCount(4);
  await expect(getTimeline(monday)).toHaveText(customized);
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.getByText("この期間には")).toHaveCount(0);

  // 短縮：確認をキャンセルすると変わらず、未反映のまま
  await reflectPeriod(page, "2099-01-19", "2099-01-20");
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("listitem")).toHaveText([/1月16日/, /1月21日/]);
  await dialog.getByRole("button", { name: "キャンセル" }).click();
  await expect(getDays(page)).toHaveCount(4);
  await expect(page.getByText(UNREFLECTED)).toBeVisible();

  // 短縮：確認して反映
  await getReflectButton(page).click();
  await dialog.getByRole("button", { name: "取り除いて反映する" }).click();
  await expect(dialog).toBeHidden();
  await expect(getDays(page)).toHaveCount(2);
  await expect(getTimeline(monday)).toHaveText(customized);
  await expect(page.getByText(UNREFLECTED)).toBeHidden();
  await expect(page.getByText("実施日数：2日間")).toBeVisible();
  await expect(summary).toContainText("11枠");
  await expect(summary).toContainText("9枠足りません");
});

test("「土日を除く」の変更を反映する", async ({ page }) => {
  await page.goto("/admin/new");
  await reflectPeriod(page, "2099-01-23", "2099-01-26");
  await expect(getDays(page)).toHaveCount(2);

  const skipWeekends = getField(page, "土日を除く");
  await skipWeekends.uncheck();
  await expect(page.getByText(UNREFLECTED)).toBeVisible();
  await getReflectButton(page).click();
  await expect(getDays(page)).toHaveCount(4);

  await skipWeekends.check();
  await getReflectButton(page).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("listitem")).toHaveText([/1月24日/, /1月25日/]);
  await dialog.getByRole("button", { name: "取り除いて反映する" }).click();
  await expect(getDays(page)).toHaveCount(2);
});

test("外した日は反映しても復活せず、元の設定のまま戻せる", async ({
  page,
  mark,
}) => {
  const title = `${mark} 実施しない日`;
  await page.goto("/admin/new");
  await fillBasicSettings(page, title);
  await reflectPeriod(page, "2099-01-19", "2099-01-21");
  const tuesday = getDay(page, "1月20日");
  await selectTime(tuesday, "終了", "15:00");

  await tuesday.getByRole("button", { name: "この日は実施しない" }).click();
  await expect(getDays(page)).toHaveCount(2);
  const excluded = page.getByRole("list", { name: "実施しない日" });
  await expect(excluded).toContainText("1月20日");
  await expect(page.getByText(UNREFLECTED)).toBeHidden();

  await reflectPeriod(page, "2099-01-19", "2099-01-22");
  await expect(getDays(page)).toHaveCount(3);
  await expect(tuesday).toHaveCount(0);

  const restore = page.getByRole("button", { name: /1月20日.*実施日に戻す/ });
  await restore.click();
  await expect(getTimeline(tuesday)).toHaveText(["14:00", "14:20", "14:40"]);
  await expect(excluded).toHaveCount(0);

  // 保存して開き直しても、間の日は「実施しない日」として残る
  await tuesday.getByRole("button", { name: "この日は実施しない" }).click();
  await page.getByRole("button", { name: "保存する" }).click();
  await getCard(page, title)
    .getByRole("link", { name: "面談設定", exact: true })
    .click();
  await expect(getField(page, "面談期間の最終日")).toHaveValue("2099-01-22");
  await expect(excluded).toContainText("1月20日");
  await getReflectButton(page).click();
  await expect(getDays(page)).toHaveCount(3);
  await restore.click();
  await expect(getDays(page)).toHaveCount(4);
});

test("期間を反映するか取り消すまで、保存できない", async ({ page, mark }) => {
  const title = `${mark} 未反映`;
  await page.goto("/admin/new");
  await fillBasicSettings(page, title);
  let posts = 0;
  page.on("request", (request) => {
    if (request.method() === "POST") posts += 1;
  });
  const save = page.getByRole("button", { name: "保存する" });
  const blocked = page.getByText("反映されていないため、保存できません");

  // 期間を入力しただけ
  await getField(page, "面談期間の初日").fill("2099-01-19");
  await getField(page, "面談期間の最終日").fill("2099-01-20");
  await expect(blocked).toBeVisible();
  await save.click();
  await expect(
    page.getByRole("group", { name: "面談期間と時間帯", exact: true }),
  ).toBeFocused();
  await expect(getReflectButton(page)).toBeInViewport();

  // 反映した後に変更し、Enterキーで送信しても保存されない
  await getReflectButton(page).click();
  await expect(blocked).toBeHidden();
  await getField(page, "面談期間の最終日").fill("2099-01-21");
  await getField(page, "面談名").press("Enter");
  await expect(blocked).toBeVisible();
  await getField(page, "土日を除く").uncheck();

  // 誤った期間では反映できず、今の実施日は残る
  await getField(page, "面談期間の最終日").fill("2099-01-18");
  await getReflectButton(page).click();
  await expect(page.getByText("最終日は、初日以降の日付に")).toBeVisible();
  // 誤りは直してほしい欄に結び付け、ほかの欄には付けない
  await expect(getField(page, "面談期間の最終日")).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  await expect(getField(page, "面談期間の最終日")).toHaveAccessibleDescription(
    /最終日は、初日以降の日付に/,
  );
  await expect(getField(page, "面談期間の初日")).not.toHaveAttribute(
    "aria-invalid",
  );
  await expect(getDays(page)).toHaveCount(2);
  await save.click();
  expect(posts).toBe(0);

  await page
    .getByRole("button", { name: "期間・時間帯の変更を取り消す" })
    .click();
  await expect(getField(page, "面談期間の最終日")).toHaveValue("2099-01-20");
  await expect(getField(page, "土日を除く")).toBeChecked();
  await expect(page.getByText("最終日は、初日以降の日付に")).toBeHidden();
  await expect(blocked).toBeHidden();
  await save.click();
  await expect(getCard(page, title)).toContainText("18枠");
});

test("時間帯を、追加する日だけか、すべての実施日に使うかを選べる", async ({
  page,
  mark,
}) => {
  const title = `${mark} 時間帯の一括変更`;
  await page.goto("/admin/new");
  await fillBasicSettings(page, title);
  await selectTime(page, "開始時刻", "09:00");
  await selectTime(page, "終了時刻", "10:00");
  await reflectPeriod(page, "2099-01-19", "2099-01-20");
  const monday = getDay(page, "1月19日");
  const tuesday = getDay(page, "1月20日");
  await expect(getTimeline(monday)).toHaveText(["09:00", "09:20", "09:40"]);
  const period = page.getByRole("group", {
    name: "面談期間と時間帯",
    exact: true,
  });

  // 個別の変更
  await selectTime(monday, "終了", "09:40");
  await tuesday.getByRole("button", { name: "除外時間を追加" }).click();
  await selectTime(tuesday, "除外時間1の開始", "09:20");
  await selectTime(tuesday, "除外時間1の終了", "09:40");

  // 時間帯を変えて延長すると、使う日を選ぶ。キャンセルでは変わらない
  await selectTime(page, "開始時刻", "13:00");
  await selectTime(page, "終了時刻", "14:00");
  await reflectPeriod(page, "2099-01-19", "2099-01-21");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toHaveAccessibleName("時間帯をどの日に適用しますか？");
  await expect(dialog).toContainText("既存の2日の開始・終了時刻が13:00〜14:00");
  await expect(dialog).toContainText("除外時間が新しい時間帯の外にかかります");
  await expect(dialog.getByRole("listitem")).toHaveText([/1月20日/]);
  await dialog.getByRole("button", { name: "キャンセル" }).click();
  await expect(getDays(page)).toHaveCount(2);
  await expect(page.getByText(UNREFLECTED)).toBeVisible();

  // 新しく追加する日にのみ適用
  await getReflectButton(page).click();
  await dialog
    .getByRole("button", { name: "新しく追加する日にのみ適用" })
    .click();
  await expect(dialog).toBeHidden();
  await expect(getDays(page)).toHaveCount(3);
  await expect(getTimeline(monday)).toHaveText(["09:00", "09:20"]);
  await expect(getTimeline(getDay(page, "1月21日"))).toHaveText([
    "13:00",
    "13:20",
    "13:40",
  ]);
  await expect(page.getByText(UNREFLECTED)).toBeHidden();

  // すべての実施日に適用：除外時間は残し、外にかかることを警告する
  await selectTime(page, "終了時刻", "15:00");
  await getReflectButton(page).click();
  await expect(dialog).toContainText("既存の3日");
  await dialog.getByRole("button", { name: "すべての実施日に適用" }).click();
  await expect(dialog).toBeHidden();
  const allDays = ["13:00", "13:20", "13:40", "14:00", "14:20", "14:40"];
  await expect(getTimeline(monday)).toHaveText(allDays);
  await expect(getTimeline(tuesday)).toHaveText(allDays);
  await expect(selectedTime(tuesday, "除外時間1の開始")).toHaveValue("09");
  await expect(tuesday).toContainText(
    "除外時間1が、開始〜終了の外にかかっています",
  );
  await expect(period.getByTestId("feedback")).toHaveText(
    "画面に反映しました（3日間・18枠）",
  );
  await expect(getSummary(page)).toContainText("18枠");

  // 個別の変更でも、外にかかる除外時間を警告する
  await monday.getByRole("button", { name: "除外時間を追加" }).click();
  await selectTime(monday, "除外時間1の開始", "14:40");
  await selectTime(monday, "除外時間1の終了", "15:30");
  await expect(monday).toContainText("除外時間1が、開始〜終了の外に");
  await selectTime(monday, "除外時間1の終了", "15:00");
  await expect(monday).not.toContainText("開始〜終了の外に");

  // 時間帯を変えずに延長すると、選ばずに反映する
  await reflectPeriod(page, "2099-01-19", "2099-01-22");
  await expect(dialog).toBeHidden();
  await expect(getDays(page)).toHaveCount(4);

  // 時間帯の変更と短縮を一緒に確認する
  await selectTime(page, "終了時刻", "14:00");
  await reflectPeriod(page, "2099-01-19", "2099-01-21");
  await expect(dialog).toContainText("既存の3日");
  await expect(dialog).toContainText("次の1日は、新しい面談期間に含まれない");
  await expect(dialog.getByRole("listitem").last()).toHaveText(/1月22日/);
  await dialog.getByRole("button", { name: "すべての実施日に適用" }).click();
  await expect(getDays(page)).toHaveCount(3);
  await expect(getTimeline(getDay(page, "1月21日"))).toHaveText([
    "13:00",
    "13:20",
    "13:40",
  ]);

  // 時間帯の誤りでは反映せず、今の実施日は残る
  await selectTime(page, "開始時刻", "16:00");
  await getReflectButton(page).click();
  await expect(page.getByText("終了時刻は、開始時刻より後に")).toBeVisible();
  await expect(selectedTime(page, "終了時刻")).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  await expect(selectedTime(page, "終了時刻")).toHaveAccessibleDescription(
    /終了時刻は、開始時刻より後に/,
  );
  await expect(selectedTime(page, "開始時刻")).not.toHaveAttribute(
    "aria-invalid",
  );
  await expect(dialog).toBeHidden();
  await page
    .getByRole("button", { name: "期間・時間帯の変更を取り消す" })
    .click();
  await expect(selectedTime(page, "開始時刻")).toHaveValue("13");

  // 開き直すと、最も多い時間帯を表示する
  await page.getByRole("button", { name: "保存する" }).click();
  await getCard(page, title)
    .getByRole("link", { name: "面談設定", exact: true })
    .click();
  await expect(selectedTime(page, "開始時刻")).toHaveValue("13");
  await expect(selectedTime(page, "終了時刻")).toHaveValue("14");
  await expect(page.getByText(UNREFLECTED)).toBeHidden();
});

/** 時刻の「時」の選択欄。 */
function selectedTime(scope: Page | Locator, label: string) {
  return scope
    .getByLabel(`${label}の時`, { exact: true })
    .filter({ visible: true });
}

test("どの欄とも言えない誤りは、欄に結び付けずに表示する", async ({ page }) => {
  await page.goto("/admin/new");
  await reflectPeriod(page, "2099-01-24", "2099-01-25"); // 土日だけ
  await expect(
    page.getByText("この期間には、実施できる日がありません"),
  ).toBeVisible();
  for (const label of ["面談期間の初日", "面談期間の最終日"]) {
    await expect(getField(page, label)).not.toHaveAttribute("aria-invalid");
  }
  await expect(getDays(page)).toHaveCount(0);
});

// 2027-03-19（金）〜23（火）：21日は春分の日（日曜）、22日は振替休日
test("祝日を除き、変更を反映でき、開き直しても保たれる", async ({
  page,
  mark,
}) => {
  const title = `${mark} 祝日`;
  await page.goto("/admin/new");
  await fillBasicSettings(page, title);
  await getField(page, "回答締切の日付").fill("2027-03-01");
  const skipHolidays = getField(page, "祝日を除く");
  await expect(skipHolidays).toBeChecked();
  await reflectPeriod(page, "2027-03-19", "2027-03-23");
  await expect(getDays(page)).toHaveCount(2);
  await expect(getDay(page, "3月22日")).toHaveCount(0);
  // 祝日は「実施しない日」に出さない。まとめは期間と日数だけ
  await expect(page.getByRole("list", { name: "実施しない日" })).toHaveCount(0);
  const period = page.getByRole("group", {
    name: "面談期間と時間帯",
    exact: true,
  });
  await expect(period).toContainText("実施日数：2日間");
  await expect(period).not.toContainText("反映した時間帯");
  await expect(page.getByText("祝日などは")).toHaveCount(0);

  // 祝日を含める
  await skipHolidays.uncheck();
  await expect(page.getByText(UNREFLECTED)).toBeVisible();
  await getReflectButton(page).click();
  await expect(getDays(page)).toHaveCount(3);
  await expect(getDay(page, "3月22日")).toHaveCount(1);

  // 祝日を除き直すと、確認して取り除く
  await skipHolidays.check();
  await getReflectButton(page).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("listitem")).toHaveText([/3月22日/]);
  await dialog.getByRole("button", { name: "取り除いて反映する" }).click();
  await expect(getDays(page)).toHaveCount(2);

  // 祝日を含めて保存し、開き直すと「祝日を除く」はオフになる
  await skipHolidays.uncheck();
  await getReflectButton(page).click();
  await page.getByRole("button", { name: "保存する" }).click();
  await getCard(page, title)
    .getByRole("link", { name: "面談設定", exact: true })
    .click();
  await expect(getDays(page)).toHaveCount(3);
  await expect(getField(page, "祝日を除く")).not.toBeChecked();
  await expect(page.getByText(UNREFLECTED)).toBeHidden();
});

test("祝日データがない年は、過去・未来とも案内し、反映は止めない", async ({
  page,
}) => {
  await page.goto("/admin/new");
  const notice = page.getByText(/の祝日データがないため/);

  await reflectPeriod(page, "2027-12-27", "2028-01-07");
  await expect(notice).toHaveText(
    /2028年の祝日データがないため、この年の祝日は除かれません/,
  );
  await expect(getDays(page)).toHaveCount(10);
  await expect(getDay(page, "1月3日")).toHaveCount(1); // 2028年の祝日のはずの日も残る

  await getField(page, "祝日を除く").uncheck();
  await expect(notice).toBeHidden();
  await getField(page, "祝日を除く").check();

  // 期間をずらすと、外れる日の確認が出る
  const confirm = page.getByRole("button", { name: "取り除いて反映する" });
  await reflectPeriod(page, "2024-12-23", "2024-12-27");
  await expect(notice).toHaveText(/^⚠ 2024年の祝日データがないため/);
  await confirm.click();
  await expect(getDays(page)).toHaveCount(5);
  await reflectPeriod(page, "2027-03-01", "2027-03-05");
  await expect(notice).toBeHidden();
  await confirm.click();
  await expect(getDays(page)).toHaveCount(5);
});
