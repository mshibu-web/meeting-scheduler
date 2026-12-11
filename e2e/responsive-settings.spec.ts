// 面談設定の画面を、幅を段階的に変えながら確かめる。
import { expect, test } from "./support/admin-test";
import {
  getField,
  getSummary,
  reflectPeriod,
  selectTime,
} from "./support/event-settings";

const MIN_WIDTH = 280;
const MAX_WIDTH = 1440;

test("どの画面幅でも、入力欄がそろい、はみ出さない", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile); // 幅を変えて確かめるため、1回だけ実行する
  test.setTimeout(60_000);
  await page.goto("/admin/new");
  await reflectPeriod(page, "2099-01-19", "2099-01-21");
  // 除外時間、実施しない日、エラー、枠不足、未反映の表示をすべて出す
  await page.getByRole("button", { name: "除外時間を追加" }).first().click();
  await page.getByRole("button", { name: "この日は実施しない" }).nth(1).click();
  await getField(page, "対象人数").fill("99");
  await getField(page, "必須回答数").fill("6");
  await page.getByRole("button", { name: "保存する" }).click();
  await expect(page.getByText("入力内容に誤りがあります")).toBeVisible();
  await getField(page, "面談期間の最終日").fill("2099-01-22");

  const problems: string[] = [];
  const fields = [
    ["クラス名", "対象人数（予定・人）"],
    ["1人あたりの面談時間（分）", "面談と面談の間の準備時間（分）"],
    ["最大回答数（件）", "必須回答数（件）"],
  ] as const;
  const layouts = new Set<string>();

  for (let width = MIN_WIDTH; width <= MAX_WIDTH; width += 20) {
    await page.setViewportSize({ width, height: 900 });

    for (const [left, right] of fields) {
      const a = await getField(page, left).boundingBox();
      const b = await getField(page, right).boundingBox();
      if (!a || !b) throw new Error("入力欄が見つかりません。");
      const isSideBySide = b.x >= a.x + a.width;
      layouts.add(isSideBySide ? "横並び" : "縦並び");
      const isAligned = isSideBySide
        ? Math.abs(a.y - b.y) < 1 &&
          Math.abs(a.height - b.height) < 1 &&
          Math.abs(a.width - b.width) < 1
        : Math.abs(a.x - b.x) < 1 && b.y > a.y + a.height;
      if (!isAligned) problems.push(`${width}px：${left}がずれている`);
      if (a.width < Math.min(200, width / 2)) {
        problems.push(`${width}px：${left}の幅が狭い`);
      }
    }

    problems.push(
      ...(await page.evaluate(() => {
        const found: string[] = [];
        const screen = document.documentElement.clientWidth;
        if (document.documentElement.scrollWidth > screen) {
          found.push(`${screen}px：横スクロールが出る`);
        }
        const elements = document.querySelectorAll<HTMLElement>(
          "main :is(input, select, button, p, li, label, legend, dd, dt, h1, h2)",
        );
        for (const el of elements) {
          const box = el.getBoundingClientRect();
          if (box.width === 0 || el.closest("dialog, .sr-only")) continue;
          const card = el.closest("form section")?.getBoundingClientRect();
          const isOutside = box.right > (card?.right ?? screen) + 1;
          const isClipped = el.scrollWidth > el.clientWidth + 1;
          if (isOutside || (isClipped && el.clientWidth > 0)) {
            found.push(
              `${screen}px：${el.tagName} ${el.textContent} が見切れる`,
            );
          }
        }
        return found;
      })),
    );
  }
  expect(problems).toEqual([]);
  expect([...layouts].sort()).toEqual(["横並び", "縦並び"].sort());
  await expect(getSummary(page)).toBeVisible();
});

test("時間帯を使う日を選ぶダイアログは、どの画面幅でも同じ幅のボタンを縦に並べる", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile);
  await page.goto("/admin/new");
  await reflectPeriod(page, "2099-01-19", "2099-01-23");
  await selectTime(page, "終了時刻", "16:00");
  const dialog = page.getByRole("dialog");
  const names = [
    "すべての実施日に適用",
    "新しく追加する日にのみ適用",
    "キャンセル",
  ];

  for (const [width, height] of [
    [MIN_WIDTH, 640],
    [1280, 900],
  ]) {
    await page.setViewportSize({ width, height });
    await reflectPeriod(page, "2099-01-19", "2099-01-20");
    await expect(dialog).toBeVisible();

    const box = await dialog.boundingBox();
    if (!box) throw new Error("ダイアログが見つかりません。");
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(box.y + box.height).toBeLessThanOrEqual(height);

    // 上から主な操作の順に、同じ幅・同じ左端で縦に並ぶ
    await expect(dialog.getByRole("button")).toHaveText(names);
    const boxes = [];
    for (const name of names) {
      const button = dialog.getByRole("button", { name });
      await expect(button).toBeInViewport({ ratio: 1 });
      const buttonBox = await button.boundingBox();
      if (!buttonBox) throw new Error(`${name}が見つかりません。`);
      boxes.push(buttonBox);
    }
    for (const [index, b] of boxes.entries()) {
      expect(Math.abs(b.width - boxes[0].width), `${width}px`).toBeLessThan(1);
      expect(Math.abs(b.x - boxes[0].x), `${width}px`).toBeLessThan(1);
      if (index > 0) {
        const above = boxes[index - 1];
        expect(b.y, `${width}px`).toBeGreaterThan(above.y + above.height);
      }
    }
    // 押したボタンの位置にマウスが残ると、ホバーの色になるため外す。
    await page.mouse.move(0, 0);
    const primary = dialog.getByRole("button", { name: names[0] });
    await expect(primary).toHaveCSS("background-color", "rgb(0, 124, 166)");
    for (const name of names.slice(1)) {
      await expect(dialog.getByRole("button", { name })).toHaveCSS(
        "background-color",
        "rgb(255, 255, 255)",
      );
    }

    const clipped = await dialog.evaluate((el) =>
      [...el.querySelectorAll<HTMLElement>("p, li, button, h2")]
        .filter((child) => child.scrollWidth > child.clientWidth + 1)
        .map((child) => child.textContent),
    );
    expect(clipped, `${width}px`).toEqual([]);
    await dialog.getByRole("button", { name: "キャンセル" }).click();
    await expect(dialog).toBeHidden();
  }
});
