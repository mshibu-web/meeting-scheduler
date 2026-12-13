import type { Page } from "@playwright/test";

/** 名簿の表の、園児ごとの行のまとまり（本体の行と、その下の補足の行）。 */
export const getRows = (page: Page) =>
  page.getByRole("region", { name: /^名簿/ }).locator("tbody");

/** 名前が完全に一致する園児の、行のまとまり。 */
export const getRow = (page: Page, name: string) =>
  getRows(page).filter({
    has: page.getByTestId("child-name").getByText(name, { exact: true }),
  });

/**
 * 行の「…」メニューを開いて、操作を選ぶ。
 * @param action 読み上げ用の名前（例：「山田 花子」の名前を修正）
 */
export async function chooseRowAction(page: Page, action: string) {
  const name = /^「(.+?)」/.exec(action)?.[1];
  if (!name) throw new Error(`園児名がありません: ${action}`);
  const menuButton = page.getByRole("button", {
    name: `「${name}」の操作`,
    exact: true,
  });
  await menuButton.click();
  // 行の中にも同じ名前のボタン（URLの発行など）があるため、開いたメニューの中から選ぶ。
  const menuId = await menuButton.getAttribute("aria-controls");
  await page
    .locator(`[id="${menuId}"]`)
    .getByRole("button", { name: action, exact: true })
    .click();
}
