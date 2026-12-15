import { expect, test } from "./support/admin-test";
import {
  createEvent,
  reflectPeriod,
  fillBasicSettings,
  getCard,
  getField,
  getSummary,
  getTimeline,
  getWindows,
  selectTime,
} from "./support/event-settings";

// 管理画面はPCでの利用を主とする。スマートフォンでは、はみ出しだけを確認する。
test.describe("面談設定", () => {
  test.beforeEach(({ isMobile }) => {
    test.skip(isMobile);
  });

  test("T02〜T05 案件を作り、保存した内容を開いて変更できる", async ({
    page,
    mark,
  }) => {
    const title = `${mark} 個人面談`;
    await page.goto("/admin");
    await page.getByRole("link", { name: "新しい面談案件を作る" }).click();
    await fillBasicSettings(page, title);

    // 2099-01-17（土）〜20（火）のうち、土日を除く2日
    await reflectPeriod(page, "2099-01-17", "2099-01-20");
    const days = page.getByRole("group", { name: /^実施日\d/ });
    await expect(days).toHaveCount(2);

    const day1 = days.nth(0);
    await expect(day1.getByLabel("日付", { exact: true })).toHaveValue(
      "2099-01-19",
    );
    await expect(page.getByText(/2099年1月19日.*〜1月20日/)).toBeVisible();
    await expect(page.getByText("実施日数：2日間")).toBeVisible();

    const summary = getSummary(page);
    await selectTime(day1, "終了", "15:00");
    await expect(getTimeline(day1)).toHaveText(["14:00", "14:20", "14:40"]);
    await expect(summary).toContainText("12枠"); // 3個＋9個

    // 除外時間の分だけ枠が減る。除外時間は、希望時間帯の後に表示する
    await day1.getByRole("button", { name: "除外時間を追加" }).click();
    await selectTime(day1, "除外時間1の開始", "14:15");
    await selectTime(day1, "除外時間1の終了", "14:30");
    await expect(getTimeline(day1)).toHaveText([
      "14:00",
      "14:30",
      "除外 14:15〜14:30",
    ]);
    await expect(summary).toContainText("11枠");
    await day1
      .getByRole("button", { name: "この日の時間を全日にコピー" })
      .click();
    await expect(summary).toContainText("4枠");

    await days
      .nth(1)
      .getByRole("button", { name: "この日は実施しない" })
      .click();
    await expect(page.getByText("実施日数：1日間")).toBeVisible();

    await getField(page, "準備時間").fill("0");
    await expect(getTimeline(day1)).toHaveText([
      "14:00",
      "14:30",
      "14:45",
      "除外 14:15〜14:30",
    ]);
    // 希望時間帯（14:00〜15:00）は1つだけのため、必須回答数3件では保存できないことを示す。
    await expect(summary).toContainText(
      "希望時間帯が必須回答数（3件）より少ないため、保存できません。",
    );
    await getField(page, "必須回答数").fill("1");
    await expect(summary).toContainText(
      "希望時間帯が1個のため、保護者が選べる希望は最大1件になります。",
    );
    await page.getByRole("button", { name: "保存する" }).click();

    await expect(page).toHaveURL("/admin");
    const card = getCard(page, title);
    await expect(card).toContainText("準備中");
    await expect(card).toContainText("2099年1月12日");
    await expect(card).toContainText("17:00");
    await expect(card).toContainText("3枠");
    await expect(card).not.toContainText("足りません");
    await expect(card).toContainText("0 / 0人");

    // 保存した内容を開き直す
    await card.getByRole("link", { name: "面談設定", exact: true }).click();
    await expect(getField(page, "面談名")).toHaveValue(title);
    await expect(getField(page, "回答締切の日付")).toHaveValue("2099-01-12");
    await expect(getField(page, "回答締切の時刻の時")).toHaveValue("17");
    await expect(getField(page, "面談期間の初日")).toHaveValue("2099-01-19");
    await expect(getField(page, "準備時間")).toHaveValue("0");
    await expect(getField(page, "必須回答数")).toHaveValue("1");
    await expect(days).toHaveCount(1);
    await expect(day1.getByLabel("終了の時", { exact: true })).toHaveValue(
      "15",
    );
    await expect(day1.getByLabel("除外時間1の開始の分")).toHaveValue("15");

    await getField(page, "クラス名").fill("テスト別組");
    await page.getByRole("button", { name: "保存する" }).click();
    await expect(getCard(page, title)).toContainText("テスト別組");
  });

  test("希望時間帯の単位を選ぶと、時間帯ごとの枠数と合計を示し、保存した単位で開き直せる", async ({
    page,
    mark,
  }) => {
    const title = `${mark} 時間帯の単位`;
    await page.goto("/admin/new");
    await fillBasicSettings(page, title);
    await reflectPeriod(page, "2099-01-19", "2099-01-19");
    const day1 = page.getByRole("group", { name: /^実施日1/ });
    const summary = getSummary(page);
    const unit = page.getByRole("group", {
      name: "保護者が希望を選ぶ時間帯の単位",
    });

    // 初期値は60分。14:00〜17:00 に3つの時間帯、それぞれ3枠。
    await expect(unit.getByRole("radio", { name: /60分ごと/ })).toBeChecked();
    await expect(getWindows(day1)).toHaveText([
      "14:00〜15:003枠",
      "15:00〜16:003枠",
      "16:00〜17:003枠",
    ]);
    await expect(day1).toContainText("3時間帯・9枠");
    await expect(summary).toContainText("希望時間帯3個");
    await expect(summary).toContainText("面談枠9枠");
    // 最大回答数（5件）より時間帯が少ないことを示す。
    await expect(summary).toContainText(
      "希望時間帯が3個のため、保護者が選べる希望は最大3件になります。",
    );

    // 30分単位：面談（15分）と準備時間（5分）が30分の区切りをまたがないよう、各時間帯に1枠。
    await unit.getByText("30分ごと").click();
    await expect(getWindows(day1)).toHaveCount(6);
    await expect(getWindows(day1).first()).toHaveText("14:00〜14:301枠");
    await expect(getTimeline(day1)).toHaveText([
      "14:00",
      "14:30",
      "15:00",
      "15:30",
      "16:00",
      "16:30",
    ]);
    await expect(summary).toContainText("希望時間帯6個");
    await expect(summary).toContainText("面談枠6枠");

    // 面談時間より短い単位は選べない（面談は時間帯の中に収める）。
    await getField(page, "面談時間").fill("45");
    await page.getByRole("button", { name: "保存する" }).click();
    await expect(unit).toContainText("面談時間以上にしてください");
    await getField(page, "面談時間").fill("15");
    await expect(unit).not.toContainText("面談時間以上にしてください");

    await page.getByRole("button", { name: "保存する" }).click();
    await expect(page).toHaveURL("/admin");
    await expect(getCard(page, title)).toContainText("6枠");
    await getCard(page, title)
      .getByRole("link", { name: "面談設定", exact: true })
      .click();
    await expect(unit.getByRole("radio", { name: /30分ごと/ })).toBeChecked();
    await expect(getWindows(day1)).toHaveCount(6);
  });

  test("画面を開き直すと、保存していない入力は残らない", async ({ page }) => {
    await page.goto("/admin");
    const create = page.getByRole("link", { name: "新しい面談案件を作る" });
    await create.click();
    await getField(page, "面談名").fill("保存していない入力");
    page.once("dialog", (dialog) => dialog.accept());

    await page
      .getByRole("link", { name: "Meeting Scheduler 管理画面" })
      .click();
    await create.click();
    await expect(getField(page, "面談名")).toHaveValue("");
  });

  test("E02 設定の誤りを表示し、入力を残す", async ({ page, mark }) => {
    const title = `${mark} 誤り`;
    await page.goto("/admin/new");
    await page.getByRole("button", { name: "保存する" }).click();
    await expect(getField(page, "面談名")).toHaveAccessibleDescription(
      /面談名を入力してください/,
    );
    await expect(
      page.getByText("面談期間を入力し、実施日を反映してください。"),
    ).toBeVisible();

    // 締切の日付だけを入れると、誤りは時刻の欄に移る
    await getField(page, "回答締切の日付").fill("2099-01-12");
    await expect(
      getField(page, "回答締切の時刻の時"),
    ).toHaveAccessibleDescription(/時刻を入力してください/);

    await fillBasicSettings(page, title);
    await reflectPeriod(page, "2099-01-20", "2099-01-19");
    await expect(page.getByText("最終日は、初日以降の日付に")).toBeVisible();

    await reflectPeriod(page, "2099-01-19", "2099-01-19");
    const day1 = page.getByRole("group", { name: "実施日1" });
    await selectTime(day1, "終了", "13:00");
    await getField(page, "必須回答数").fill("6");
    await page.getByRole("button", { name: "保存する" }).click();
    await expect(getField(page, "必須回答数")).toHaveAccessibleDescription(
      /1〜5件/,
    );

    await getField(page, "必須回答数").fill("3");
    await page.getByRole("button", { name: "保存する" }).click();
    await expect(
      day1.getByText("終了時刻は、開始時刻より後にしてください。"),
    ).toBeVisible();

    await selectTime(day1, "終了", "17:00");
    await getField(page, "回答締切の日付").fill("2099-01-19");
    await selectTime(page, "回答締切の時刻", "14:00");
    await page.getByRole("button", { name: "保存する" }).click();
    await expect(getField(page, "回答締切の日付")).toHaveAccessibleDescription(
      /最初の面談枠より前/,
    );
    await expect(getField(page, "面談名")).toHaveValue(title);
    await expect(page).toHaveURL("/admin/new");
  });

  test("E02 除外時間の誤りは、欄を示し、直すか取り消すとすぐ消える", async ({
    page,
    mark,
  }) => {
    const title = `${mark} 除外時間`;
    await page.goto("/admin/new");
    await fillBasicSettings(page, title);
    await reflectPeriod(page, "2099-01-19", "2099-01-19");
    const day1 = page.getByRole("group", { name: /^実施日1/ });
    const add = day1.getByRole("button", { name: "除外時間を追加" });

    // 1つ目は空欄のまま、2つ目は開始だけを選ぶ。入力の途中でも枠数は消えない。
    await add.click();
    await expect(day1.getByText("未入力（このままなら")).toBeVisible();
    await add.click();
    await selectTime(day1, "除外時間2の開始", "14:10");
    await expect(getSummary(page)).toContainText("9枠");

    await page.getByRole("button", { name: "保存する" }).click();
    const end = day1.getByLabel("除外時間2の終了の時");
    await expect(end).toHaveAccessibleDescription(/時刻を選んでください/);
    await expect(day1.getByLabel("除外時間1の開始の時")).not.toHaveAttribute(
      "aria-invalid",
    );

    // 上の行を取り消すと、誤りは同じ行（繰り上がって1つ目）に付いたまま
    await day1.getByRole("button", { name: "除外時間1を取り消す" }).click();
    const moved = day1.getByLabel("除外時間1の終了の時");
    await expect(moved).toHaveAccessibleDescription(/時刻を選んでください/);

    await selectTime(day1, "除外時間1の終了", "14:20");
    await expect(moved).not.toHaveAttribute("aria-invalid");
    await expect(page.getByText("入力内容に誤りがあります")).toHaveCount(0);

    // 空欄の行が残っていても保存でき、保存後は残らない
    await add.click();
    await page.getByRole("button", { name: "保存する" }).click();
    const card = getCard(page, title);
    await card.getByRole("link", { name: "面談設定", exact: true }).click();
    await expect(
      page.getByRole("button", { name: /^除外時間\dを取り消す/ }),
    ).toHaveCount(1);
  });

  test("E17 通信に失敗したら入力を残し、やり直せる", async ({ page, mark }) => {
    const title = `${mark} 通信`;
    await page.goto("/admin/new");
    await fillBasicSettings(page, title);
    await reflectPeriod(page, "2099-01-19", "2099-01-19");

    await page.route("**/admin/new", (route) => route.abort());
    await page.getByRole("button", { name: "保存する" }).click();
    await expect(page.getByText("保存できませんでした")).toBeVisible();
    await expect(getField(page, "面談名")).toHaveValue(title);

    await page.unroute("**/admin/new");
    await page.getByRole("button", { name: "保存する" }).click();
    await expect(getCard(page, title)).toBeVisible();
  });

  test("E03 園児より枠が少ないと、一覧と設定画面で警告する", async ({
    page,
    admin,
    mark,
  }) => {
    const title = `${mark} 枠不足`;
    const id = await createEvent(admin.client, title);
    const { error } = await admin.client.rpc("add_children", {
      p_event_id: id,
      p_names: ["テスト園児01", "テスト園児02", "テスト園児03", "テスト園児04"],
    });
    expect(error?.code).toBeUndefined();

    await page.goto("/admin");
    const card = getCard(page, title);
    await expect(card).toContainText("0 / 4人");
    await expect(card).toContainText("未設定");
    await expect(card).toContainText("面談枠が3枠足りません");

    // 登録人数より枠が少ないと、画面を通さなくても受付を始められない
    const start = () =>
      admin.client.rpc("start_collecting", { p_event_id: id });
    expect((await start()).error?.message).toBe("not_enough_slots");

    await card.getByRole("link", { name: "面談設定", exact: true }).click();
    const summary = getSummary(page);
    await expect(summary).toContainText("対象4人に対して1枠");
    await selectTime(
      page.getByRole("group", { name: /^実施日1/ }),
      "終了",
      "17:00",
    );
    await expect(summary).toContainText("人数分の枠があります");

    // 予定は100人で足りないままでも、登録人数分の枠があれば受付を始められる
    await getField(page, "対象人数").fill("100");
    await expect(summary).toContainText("面談枠が91枠足りません");
    await page.getByRole("button", { name: "保存する" }).click();
    await expect(getCard(page, title)).toContainText("面談枠が91枠足りません");
    expect((await start()).error?.code).toBeUndefined();
  });

  test("E03 予定人数に対する不足を表示し、足りなくても保存できる", async ({
    page,
    mark,
  }) => {
    const title = `${mark} 予定人数`;
    await page.goto("/admin/new");
    await fillBasicSettings(page, title);
    await reflectPeriod(page, "2099-01-19", "2099-01-19"); // 9枠
    const planned = getField(page, "対象人数");
    const summary = getSummary(page);

    await planned.fill("9");
    await expect(summary).toContainText("人数分の枠があります");
    await planned.fill("10");
    await expect(summary).toContainText("面談枠が1枠足りません");
    await expect(summary).toContainText("実施日や時間帯を追加してください");

    await planned.fill("101");
    await page.getByRole("button", { name: "保存する" }).click();
    await expect(planned).toHaveAccessibleDescription(/1〜100人/);
    await planned.fill("10");
    await expect(planned).not.toHaveAttribute("aria-invalid");

    await page.getByRole("button", { name: "保存する" }).click();
    const card = getCard(page, title);
    await expect(card).toContainText("10人");
    await expect(card).toContainText("面談枠が1枠足りません");
    await card.getByRole("link", { name: "面談設定", exact: true }).click();
    await expect(planned).toHaveValue("10");
  });

  for (const path of [
    "/admin/no-such-event/settings",
    "/admin/00000000-0000-4000-8000-000000000000/settings",
  ]) {
    test(`存在しない案件は「見つからない」と案内する: ${path}`, async ({
      page,
    }) => {
      await page.goto(path);
      await expect(
        page.getByRole("heading", { name: "ページが見つかりません" }),
      ).toBeVisible();
    });
  }
});

test.describe("案件の削除（確認ダイアログ）", () => {
  test.beforeEach(({ isMobile }) => {
    test.skip(isMobile);
  });

  test("JavaScriptの準備が終わるまで、操作できない", async ({
    page,
    admin,
    mark,
  }) => {
    const id = await createEvent(admin.client, `${mark} 準備前`);
    let release = () => {};
    const released = new Promise<void>((resolve) => (release = resolve));
    await page.route("**/*.js*", async (route) => {
      await released;
      await route.continue();
    });
    await page.goto(`/admin/${id}/settings`, { waitUntil: "commit" });

    const open = page.getByRole("button", { name: "案件を削除" });
    await expect(open).toBeDisabled();
    await expect(getField(page, "面談名")).toBeDisabled();
    await expect(page.getByRole("button", { name: "保存する" })).toBeDisabled();

    release();
    await expect(getField(page, "面談名")).toBeEnabled();
    await open.click();
    await expect(page.getByRole("dialog")).toBeVisible();
  });

  test("キャンセルとEscで閉じ、削除されない", async ({ page, admin, mark }) => {
    const title = `${mark} 取り消し`;
    await page.goto(
      `/admin/${await createEvent(admin.client, title)}/settings`,
    );
    const open = page.getByRole("button", { name: "案件を削除" });
    const dialog = page.getByRole("dialog");

    await open.click();
    await dialog.getByRole("button", { name: "キャンセル" }).click();
    await expect(dialog).toBeHidden();

    await open.click();
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();

    await page.goto("/admin");
    await expect(getCard(page, title)).toBeVisible();
  });

  test("一覧のゴミ箱から、案件名を確かめて削除できる", async ({
    page,
    admin,
    mark,
  }) => {
    const title = `${mark} 一覧から削除`;
    const other = `${mark} 残す案件`;
    const started = `${mark} 受付中`;
    await createEvent(admin.client, title);
    await createEvent(admin.client, other);
    const startedId = await createEvent(admin.client, started);
    const { error } = await admin.client.rpc("start_collecting", {
      p_event_id: startedId,
    });
    expect(error?.code).toBeUndefined();

    await page.goto("/admin");
    // 受付を始めた案件には、ゴミ箱を表示しない
    await expect(getCard(page, started)).toContainText("回答受付中");
    await expect(getCard(page, started).getByRole("button")).toHaveCount(0);

    const trash = page.getByRole("button", { name: `「${title}」を削除` });
    const box = await trash.boundingBox();
    expect(Math.min(box?.width ?? 0, box?.height ?? 0)).toBeGreaterThanOrEqual(
      44,
    );

    await trash.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText(title);
    await expect(
      dialog.getByRole("button", { name: "キャンセル" }),
    ).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(dialog).toBeHidden();
    await expect(getCard(page, title)).toBeVisible();

    await trash.click();
    await dialog.getByRole("button", { name: "削除する" }).click();
    await expect(getCard(page, title)).toHaveCount(0);
    await expect(getCard(page, other)).toBeVisible();
  });

  test("処理中は閉じず、二重に実行されない。成功すると一覧へ移動する", async ({
    page,
    admin,
    mark,
  }) => {
    const title = `${mark} 処理中`;
    await page.goto(
      `/admin/${await createEvent(admin.client, title)}/settings`,
    );
    let posts = 0;
    let release = () => {};
    const released = new Promise<void>((resolve) => (release = resolve));
    await page.route("**/settings", async (route) => {
      if (route.request().method() === "POST") {
        posts += 1;
        await released;
      }
      await route.continue();
    });

    await page.getByRole("button", { name: "案件を削除" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "削除する" }).click();
    await expect(
      dialog.getByRole("button", { name: "削除中…" }),
    ).toBeDisabled();
    await expect(
      dialog.getByRole("button", { name: "キャンセル" }),
    ).toBeDisabled();
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeVisible();

    release();
    await expect(page).toHaveURL("/admin");
    await expect(
      page.getByRole("heading", { name: "ダッシュボード" }),
    ).toBeVisible();
    await expect(getCard(page, title)).toHaveCount(0);
    expect(posts).toBe(1);
  });

  test("失敗の理由を表示し、開き直すと消える", async ({
    page,
    admin,
    mark,
  }) => {
    const id = await createEvent(admin.client, `${mark} 失敗`);
    await page.goto(`/admin/${id}/settings`);
    // 別の画面で、先に削除された状態にする
    await admin.client.rpc("delete_event", { p_event_id: id });

    const open = page.getByRole("button", { name: "案件を削除" });
    const dialog = page.getByRole("dialog");
    await open.click();
    await dialog.getByRole("button", { name: "削除する" }).click();
    await expect(dialog.getByRole("alert")).toContainText(
      "案件が見つかりません",
    );

    await dialog.getByRole("button", { name: "キャンセル" }).click();
    await open.click();
    await expect(dialog.getByRole("alert")).toHaveCount(0);
  });

  test("通信に失敗したら共通の文言だけを表示し、再試行で成功する", async ({
    page,
    admin,
    mark,
  }) => {
    const title = `${mark} 再試行`;
    await page.goto(
      `/admin/${await createEvent(admin.client, title)}/settings`,
    );
    await page.route("**/settings", (route) => route.abort());
    await page.getByRole("button", { name: "案件を削除" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "削除する" }).click();
    await expect(dialog.getByRole("alert")).toHaveText(
      "⚠ 処理を完了できませんでした。通信状況を確認して、もう一度お試しください。",
    );

    await page.unroute("**/settings");
    await dialog.getByRole("button", { name: "もう一度試す" }).click();
    await expect(page).toHaveURL("/admin");
    await expect(getCard(page, title)).toHaveCount(0);
  });
});

test("管理画面が横にはみ出さない", async ({ page, admin, mark }) => {
  const title = `${mark} ${"長い名前".repeat(12)}`;
  const id = await createEvent(admin.client, title);
  for (const path of ["/admin", "/admin/new", `/admin/${id}/settings`]) {
    await page.goto(path);
    await expect(page.locator("main h1")).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
});

test("管理画面に、タイムゾーンの表記を出さない", async ({
  page,
  admin,
  mark,
}) => {
  const id = await createEvent(admin.client, `${mark} 表記`);
  for (const path of ["/admin", "/admin/new", `/admin/${id}/settings`]) {
    await page.goto(path);
    await expect(page.locator("main h1")).toBeVisible();
    // 内部の日時処理は日本時間のまま。画面の文言だけを確かめる。
    await expect(page.locator("body"), path).not.toContainText(
      /日本時間|JST|Asia\/Tokyo|UTC|GMT/,
    );
  }
});
