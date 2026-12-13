import type { Page } from "@playwright/test";
import { expect, test } from "./support/admin-test";
import { createEvent, getCard, getField } from "./support/event-settings";

// 回答受付の開始（start_collecting）と、受付開始後の面談枠の不足（D3）。画面の確認はPCで行う。

/** 2枠（2099-01-19 14:00〜14:15・14:20〜14:35）の設定。 */
const TWO_SLOTS = [
  ["14:00", "14:15"],
  ["14:20", "14:35"],
].map(([start, end]) => ({
  starts_at: `2099-01-19T${start}:00+09:00`,
  ends_at: `2099-01-19T${end}:00+09:00`,
}));

const getStartSection = (page: Page) =>
  page.getByRole("region", { name: "回答受付の開始" });

test.beforeEach(({ isMobile }) => {
  test.skip(isMobile);
});

test("条件を満たせば、確認して回答の受付を開始でき、開始後は設定を変更できない", async ({
  page,
  admin,
  mark,
}) => {
  const title = `${mark} 受付開始`;
  const id = await createEvent(admin.client, title, { slots: TWO_SLOTS });
  await admin.client.rpc("add_children", {
    p_event_id: id,
    p_names: ["山田 花子", "佐藤 太郎"],
  });

  // ダッシュボードの「次にやること」から、受付開始の欄へ移る。
  await page.goto("/admin");
  await getCard(page, title)
    .getByRole("link", { name: "回答受付を開始する" })
    .click();
  await expect(page).toHaveURL(`/admin/${id}/settings#start-collecting`);
  const section = getStartSection(page);
  await expect(section).toBeInViewport();

  // 面談設定に保存していない変更がある間は、開始させず、保存を案内する。
  const titleField = getField(page, "面談名");
  await titleField.fill(`${title} 変更`);
  await expect(section).toContainText(
    "面談設定を保存してから、回答受付を開始してください。",
  );
  await expect(section.getByRole("button")).toHaveCount(0);
  await titleField.fill(title);
  await expect(
    section.getByRole("button", { name: "回答受付を開始" }),
  ).toBeVisible();

  // キャンセルでは開始しない。
  await section.getByRole("button", { name: "回答受付を開始" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toHaveAccessibleName("回答の受付を開始しますか？");
  await expect(dialog).toContainText("回答締切2099年1月12日(月) 17:00");
  await expect(dialog).toContainText("面談枠2枠");
  await expect(dialog).toContainText("対象の園児2人");
  await expect(dialog).toContainText(
    "開始後は、日程や回答条件などの面談設定を変更できません",
  );
  await dialog.getByRole("button", { name: "キャンセル" }).click();
  await expect(dialog).toBeHidden();

  await section.getByRole("button", { name: "回答受付を開始" }).click();
  await dialog.getByRole("button", { name: "開始する" }).click();
  await expect(page).toHaveURL(`/admin/${id}/responses`);
  await expect(page.getByText("回答の受付を開始しました")).toBeVisible();

  await page.goto(`/admin/${id}/settings`);
  await expect(
    page.getByText("この案件は「回答受付中」のため、設定を変更できません。"),
  ).toBeVisible();
  await expect(getStartSection(page)).toHaveCount(0);
});

test("開始できない理由を示し、開始のボタンは出さない", async ({
  page,
  admin,
  mark,
}) => {
  // 1枠に対して、園児2人。必須の希望数（2件）にも足りない。
  const id = await createEvent(admin.client, `${mark} 開始できない`, {
    required_choices: 2,
  });
  await admin.client.rpc("add_children", {
    p_event_id: id,
    p_names: ["山田 花子", "佐藤 太郎"],
  });
  await page.goto(`/admin/${id}/settings`);
  const section = getStartSection(page);
  await expect(section).toContainText("次の理由で、まだ開始できません。");
  await expect(section.getByRole("listitem")).toHaveText([
    /必須の希望数（2件）/,
    /対象外を除く2人/,
  ]);
  await expect(section.getByRole("button")).toHaveCount(0);

  // 辞退した園児を対象外にすると、園児数の理由は消える。
  const { data } = await admin.client
    .from("children")
    .select("id")
    .eq("event_id", id)
    .eq("name", "佐藤 太郎")
    .single();
  await admin.client.rpc("set_child_excluded", {
    p_child_id: data!.id,
    p_is_excluded: true,
  });
  await page.reload();
  await expect(section.getByRole("listitem")).toHaveText([
    /必須の希望数（2件）/,
  ]);
});

test("受付開始後に枠が足りなくなる追加は、登録の前に確かめ、注意と解消の方法を示す", async ({
  page,
  admin,
  mark,
}) => {
  const title = `${mark} 受付後の追加`;
  const id = await createEvent(admin.client, title, { slots: TWO_SLOTS });
  await admin.client.rpc("add_children", {
    p_event_id: id,
    p_names: ["山田 花子"],
  });
  await admin.client.rpc("start_collecting", { p_event_id: id });
  await page.goto(`/admin/${id}/responses`);
  const field = page.getByLabel("園児名（1行に1人）");
  const shortage = page.getByTestId("slot-shortage");

  // 枠が足りる追加は、そのまま登録する。
  await field.fill("佐藤 太郎");
  await page.getByRole("button", { name: "1人を登録" }).click();
  await expect(
    page.locator("form").getByText("1人を登録しました"),
  ).toBeVisible();
  await expect(shortage).toHaveCount(0);

  // 足りなくなる追加は確かめる。キャンセルでは登録しない。
  await field.fill("鈴木 一郎\n高橋 次郎");
  await page.getByRole("button", { name: "2人を登録" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toHaveAccessibleName("面談枠が足りなくなります");
  await expect(dialog).toContainText(
    "登録すると、対象4人に対して2枠となり、2枠足りなくなります。",
  );
  await expect(dialog).toContainText(
    "希望外の日時に自動で割り当てることはありません",
  );
  await dialog.getByRole("button", { name: "キャンセル" }).click();
  await expect(
    page.getByRole("heading", { name: "名簿（2人）" }),
  ).toBeVisible();
  await expect(field).toHaveValue("鈴木 一郎\n高橋 次郎");

  await page.getByRole("button", { name: "2人を登録" }).click();
  await dialog.getByRole("button", { name: "2人を登録する" }).click();
  await expect(
    page.getByRole("heading", { name: "名簿（4人）" }),
  ).toBeVisible();
  await expect(field).toHaveValue("");

  // 名簿とダッシュボードに、不足と解消の方法を示す。
  await expect(shortage).toContainText("面談枠が2枠足りません。");
  await expect(shortage).toContainText("「対象外」にするか");
  await expect(shortage).toContainText("日程調整で個別に対応");
  await page.goto("/admin");
  await expect(getCard(page, title).getByTestId("slot-shortage")).toContainText(
    "面談枠が2枠足りません。",
  );
});
