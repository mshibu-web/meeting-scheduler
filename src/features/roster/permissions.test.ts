import { expect, test } from "vitest";
import { getRosterPermissions } from "./permissions";

test.each([
  ["preparing", true, true, true, true],
  ["collecting", true, true, false, true],
  ["adjusting", true, true, false, true],
  ["confirmed", false, true, false, true],
  ["ended", false, false, false, false],
] as const)(
  "%s：追加 %s・修正 %s・削除 %s・URL %s",
  (status, canAdd, canRename, canDelete, canIssueLinks) => {
    expect(getRosterPermissions(status)).toEqual({
      canAdd,
      canRename,
      canDelete,
      canIssueLinks,
    });
  },
);
