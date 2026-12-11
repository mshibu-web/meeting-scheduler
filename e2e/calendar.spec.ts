import type { Page } from "@playwright/test";
import { expect, test } from "./support/admin-test";
import { getField } from "./support/event-settings";

const getCalendar = (page: Page) => page.getByRole("dialog");
const open = (page: Page, label: string) =>
  page.getByRole("button", { name: `${label}のカレンダーを開く` }).click();

test("スマートフォンでは、自作のカレンダーを出さない（OS標準のものを使う）", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile);
  await page.goto("/admin/new");
  await expect(getField(page, "面談期間の初日")).toBeVisible();
  await expect(
    page.getByRole("button", { name: /カレンダーを開く/ }),
  ).toHaveCount(0);
});

test.describe("PCのカレンダー", () => {
  test.beforeEach(async ({ page, isMobile }) => {
    test.skip(isMobile);
    await page.goto("/admin/new");
    await expect(getField(page, "面談名")).toBeEnabled();
  });

  test("左右の矢印で月を移動し、日付を選ぶ", async ({ page }) => {
    const from = getField(page, "面談期間の初日");
    await from.fill("2099-01-19");
    await open(page, "面談期間の初日");
    const calendar = getCalendar(page);
    await expect(calendar).toContainText("2099年1月");
    const selected = calendar.getByRole("button", { name: /1月19日/ });
    await expect(selected).toHaveAttribute("aria-pressed", "true");
    await expect(selected).toBeFocused();

    // 前の月は左、次の月は右。年月は中央
    const previous = calendar.getByRole("button", { name: "前の月" });
    const next = calendar.getByRole("button", { name: "次の月" });
    const [left, right, whole, title] = await Promise.all(
      [previous, next, calendar, calendar.getByText("2099年1月")].map(
        async (locator) => {
          const box = await locator.boundingBox();
          if (!box) throw new Error("カレンダーが見つかりません。");
          return box;
        },
      ),
    );
    const center = (box: typeof whole) => box.x + box.width / 2;
    expect(center(left)).toBeLessThan(center(title));
    expect(center(title)).toBeLessThan(center(right));
    expect(Math.abs(center(title) - center(whole))).toBeLessThan(2);
    for (const { width, height } of [left, right]) {
      expect(Math.min(width, height)).toBeGreaterThanOrEqual(44);
    }

    await previous.click();
    await expect(calendar).toContainText("2098年12月");
    await next.click();
    await next.click();
    await expect(calendar).toContainText("2099年2月");
    await calendar.getByRole("button", { name: /2月3日/ }).click();
    await expect(calendar).toBeHidden();
    await expect(from).toHaveValue("2099-02-03");
    await expect(page.getByText("まだ反映されていません")).toBeVisible();

    // 最終日が空欄なら、初日の月を開く
    await open(page, "面談期間の最終日");
    await expect(getCalendar(page)).toContainText("2099年2月");
  });

  test("祝日を、色だけでなく文字と名称で示す", async ({ page }) => {
    await getField(page, "面談期間の初日").fill("2027-01-08");
    await open(page, "面談期間の初日");
    const calendar = getCalendar(page);
    const holiday = calendar.getByRole("button", {
      name: "2027年1月11日(月) 成人の日",
    });
    await expect(holiday).toContainText("祝");
    await expect(holiday).toHaveAttribute("title", "成人の日");
    const weekday = calendar.getByRole("button", { name: /1月12日/ });
    await expect(weekday).not.toContainText("祝");
    await expect(weekday).not.toHaveAttribute("title");
    // 振替休日も示す
    await calendar.getByRole("button", { name: "次の月" }).click();
    await calendar.getByRole("button", { name: "次の月" }).click();
    await expect(
      calendar.getByRole("button", { name: "2027年3月22日(月) 休日" }),
    ).toContainText("祝");
  });

  test("土曜はブルー、日曜・祝日はレッドで示し、数字の位置をそろえる", async ({
    page,
  }) => {
    const RED = "rgb(179, 38, 30)";
    const BLUE = "rgb(0, 124, 166)";
    const NAVY = "rgb(36, 59, 80)";
    const WHITE = "rgb(255, 255, 255)";
    await getField(page, "面談期間の初日").fill("2027-01-08");
    await open(page, "面談期間の初日");
    const calendar = getCalendar(page);
    await page.mouse.move(0, 0); // ホバーの色を避ける
    const header = (name: string) =>
      calendar.getByRole("columnheader", { name, exact: true });
    await expect(header("日")).toHaveCSS("color", RED);
    await expect(header("土")).toHaveCSS("color", BLUE);
    await expect(header("月")).toHaveCSS("color", NAVY);

    const day = (name: RegExp) => calendar.getByRole("button", { name });
    await expect(day(/1月2日\(土\)/)).toHaveCSS("color", BLUE);
    await expect(day(/1月3日\(日\)/)).toHaveCSS("color", RED);
    await expect(day(/1月11日\(月\) 成人の日/)).toHaveCSS("color", RED);
    await expect(day(/1月12日\(火\)/)).toHaveCSS("color", NAVY);
    // マウスを重ねても、背景との差を4.5:1以上に保つ（土曜は濃い青、日曜・祝日は赤のまま）
    await day(/1月2日\(土\)/).hover();
    await expect(day(/1月2日\(土\)/)).toHaveCSS("color", "rgb(14, 98, 132)");
    await expect(day(/1月2日\(土\)/)).toHaveCSS(
      "background-color",
      "rgb(216, 241, 250)",
    );
    await day(/1月3日\(日\)/).hover();
    await expect(day(/1月3日\(日\)/)).toHaveCSS("color", RED);
    await page.mouse.move(0, 0);

    // 選択中は、色に関係なく白い文字
    await expect(day(/1月8日\(金\)/)).toHaveCSS("color", WHITE);

    // 祝日の有無で、セルの高さと数字の位置が変わらない（11日は祝日、12日は平日）
    const boxOf = async (name: RegExp) => {
      const button = day(name);
      const [cell, digit] = await Promise.all([
        button.boundingBox(),
        button.locator("span").first().boundingBox(),
      ]);
      if (!cell || !digit) throw new Error("日付が見つかりません。");
      return { cell, digit };
    };
    const holiday = await boxOf(/1月11日/);
    const weekday = await boxOf(/1月12日/);
    expect(holiday.cell.height).toBe(weekday.cell.height);
    expect(holiday.digit.y - holiday.cell.y).toBe(
      weekday.digit.y - weekday.cell.y,
    );
    const rows = await calendar
      .locator("tbody tr")
      .evaluateAll((trs) => trs.map((tr) => tr.getBoundingClientRect().height));
    expect(new Set(rows).size).toBe(1);
  });

  test("祝日の土曜はレッドにし、今日は色付きの文字にしない", async ({
    page,
  }) => {
    await getField(page, "面談期間の初日").fill("2025-05-01");
    await open(page, "面談期間の初日");
    const calendar = getCalendar(page);
    await page.mouse.move(0, 0);
    await expect(
      calendar.getByRole("button", { name: /5月3日\(土\) 憲法記念日/ }),
    ).toHaveCSS("color", "rgb(179, 38, 30)");

    // 今日はピンクの背景のため、曜日に関係なく紺の文字にする
    await page.keyboard.press("Escape");
    await getField(page, "面談期間の初日").fill("");
    await open(page, "面談期間の初日");
    await page.mouse.move(0, 0);
    await expect(
      getCalendar(page).getByRole("button", { name: /今日/ }),
    ).toHaveCSS("color", "rgb(36, 59, 80)");
  });

  test("キーボードで操作でき、Escや外側のクリックで閉じる", async ({
    page,
  }) => {
    const deadline = getField(page, "回答締切の日付");
    await deadline.fill("2099-01-31");
    const calendar = getCalendar(page);

    // 日付欄で、標準のカレンダーを開くキーを押すと、自作のものが開く
    await deadline.press("Alt+ArrowDown");
    await expect(calendar).toBeVisible();
    await expect(
      calendar.getByRole("button", { name: /1月31日/ }),
    ).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(
      calendar.getByRole("button", { name: /2月1日/ }),
    ).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("PageDown");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("Enter");
    await expect(calendar).toBeHidden();
    await expect(deadline).toHaveValue("2099-03-07");

    await open(page, "回答締切の日付");
    await page.keyboard.press("Escape");
    await expect(calendar).toBeHidden();
    await open(page, "回答締切の日付");
    await page.getByRole("heading", { name: "新しい面談案件" }).click();
    await expect(calendar).toBeHidden();
    // もう一度ボタンを押しても閉じる
    await open(page, "回答締切の日付");
    await open(page, "回答締切の日付");
    await expect(calendar).toBeHidden();
    await expect(deadline).toHaveValue("2099-03-07");
  });

  test("どの画面幅でも、カレンダーが画面に収まる", async ({ page }) => {
    for (const width of [280, 360, 640, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 700 });
      for (const label of ["回答締切の日付", "面談期間の最終日"]) {
        await open(page, label);
        const box = await getCalendar(page).boundingBox();
        const place = `${width}px ${label}`;
        expect(box?.x, place).toBeGreaterThanOrEqual(0);
        expect((box?.x ?? 0) + (box?.width ?? 0), place).toBeLessThanOrEqual(
          width,
        );
        await page.keyboard.press("Escape");
      }
    }
  });
});
