import { expect, test } from "vitest";
import type { LinkState } from "@/features/roster/queries";
import { countLinkStates, getIssueTargets, getReissueTargets } from "./targets";

function child(
  id: string,
  linkState: LinkState,
  { isExcluded = false, hasResponded = false } = {},
) {
  return { id, linkState, isExcluded, hasResponded };
}

const CHILDREN = [
  child("未発行", "none"),
  child("未配布", "undistributed"),
  child("未配布・回答済み", "undistributed", { hasResponded: true }),
  child("配布済み", "distributed"),
  child("配布済み・回答済み", "distributed", { hasResponded: true }),
  child("対象外・未発行", "none", { isExcluded: true }),
  child("対象外・未配布", "undistributed", { isExcluded: true }),
];
const ids = (list: { id: string }[]) => list.map((item) => item.id);

test("一括発行は、対象外でない未発行の園児だけ", () => {
  expect(ids(getIssueTargets(CHILDREN))).toEqual(["未発行"]);
});

test("一括再発行は、未配布かつ未回答の園児だけ（配布済み・回答済み・対象外・未発行は除く）", () => {
  expect(ids(getReissueTargets(CHILDREN))).toEqual(["未配布"]);
});

test("配布の状況は、対象外を除いて数える", () => {
  expect(countLinkStates(CHILDREN)).toEqual({
    distributed: 2,
    undistributed: 2,
    none: 1,
  });
  expect(countLinkStates([])).toEqual({
    distributed: 0,
    undistributed: 0,
    none: 0,
  });
});
