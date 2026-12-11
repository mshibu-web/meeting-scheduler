import { expect, test } from "vitest";
import { countChildren } from "./summary";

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
