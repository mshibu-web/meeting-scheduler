import { expect, test } from "vitest";
import {
  countChildren,
  countResponses,
  matchesResponseFilter,
} from "./summary";

test("対象外の園児は、登録人数に数えない", () => {
  expect(countChildren([])).toEqual({ activeCount: 0, excludedCount: 0 });
  expect(
    countChildren([
      { isExcluded: false },
      { isExcluded: true },
      { isExcluded: false },
    ]),
  ).toEqual({ activeCount: 2, excludedCount: 1 });
});

test("回答の状況は対象外を除いて数え、回答率は切り捨てる", () => {
  const child = (hasResponded: boolean, isExcluded = false) => ({
    hasResponded,
    isExcluded,
  });
  expect(countResponses([])).toEqual({
    answered: 0,
    unanswered: 0,
    rate: null,
  });
  expect(
    countResponses([
      child(true),
      child(false),
      child(false),
      child(true, true),
    ]),
  ).toEqual({ answered: 1, unanswered: 2, rate: 33 });
  // 199/200 人でも 100% にしない。
  const many = [
    ...Array.from({ length: 199 }, () => child(true)),
    child(false),
  ];
  expect(countResponses(many).rate).toBe(99);
  expect(countResponses([child(true)]).rate).toBe(100);
});

test("回答の絞り込みでは、対象外の園児を回答済み・未回答のどちらにも含めない", () => {
  const answered = { hasResponded: true, isExcluded: false };
  const unanswered = { hasResponded: false, isExcluded: false };
  const excluded = { hasResponded: true, isExcluded: true };
  const filter = (f: "all" | "answered" | "unanswered") =>
    [answered, unanswered, excluded].map((c) => matchesResponseFilter(c, f));
  expect(filter("all")).toEqual([true, true, true]);
  expect(filter("answered")).toEqual([true, false, false]);
  expect(filter("unanswered")).toEqual([false, true, false]);
});
