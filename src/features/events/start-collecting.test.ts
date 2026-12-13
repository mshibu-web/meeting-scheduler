import { expect, test } from "vitest";
import { getStartBlockers } from "./start-collecting";

const DEADLINE = new Date("2099-01-12T08:00:00Z");
const BEFORE = new Date(DEADLINE.getTime() - 1);
const ready = {
  answerDeadline: DEADLINE,
  slotCount: 3,
  requiredChoices: 2,
  childCount: 3,
};

test("締切前で、枠数が必須の希望数と園児数（対象外を除く）以上なら開始できる", () => {
  expect(getStartBlockers(ready, BEFORE)).toEqual([]);
  // 園児が未登録でも、DBと同じく開始できる（受付開始後も園児を追加できるため）。
  expect(getStartBlockers({ ...ready, childCount: 0 }, BEFORE)).toEqual([]);
});

test("締切ちょうどから開始できない", () => {
  expect(getStartBlockers(ready, DEADLINE)).toEqual([
    "回答締切を過ぎています。回答締切を変更してください。",
  ]);
});

test("枠数が必須の希望数より少ないと開始できない（境界は同数で開始できる）", () => {
  expect(
    getStartBlockers({ ...ready, slotCount: 2, childCount: 2 }, BEFORE),
  ).toEqual([]);
  const blockers = getStartBlockers(
    { ...ready, slotCount: 1, childCount: 1 },
    BEFORE,
  );
  expect(blockers).toHaveLength(1);
  expect(blockers[0]).toContain("必須の希望数（2件）");
});

test("枠数が園児数より少ないと開始できず、解消の方法を示す", () => {
  const blockers = getStartBlockers({ ...ready, childCount: 4 }, BEFORE);
  expect(blockers).toHaveLength(1);
  expect(blockers[0]).toContain("対象外を除く4人");
  expect(blockers[0]).toContain("「対象外」");
});

test("理由が複数あれば、すべて示す", () => {
  expect(
    getStartBlockers({ ...ready, slotCount: 1, childCount: 5 }, DEADLINE),
  ).toHaveLength(3);
});
