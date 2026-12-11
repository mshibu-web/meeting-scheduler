import { expect, test } from "vitest";
import { getRosterPermissions } from "./permissions";

test.each([
  ["preparing", true, true, true],
  ["collecting", true, true, false],
  ["adjusting", true, true, false],
  ["confirmed", false, true, false],
  ["ended", false, false, false],
] as const)(
  "%s：追加 %s・修正 %s・削除 %s",
  (status, canAdd, canRename, canDelete) => {
    expect(getRosterPermissions(status)).toEqual({
      canAdd,
      canRename,
      canDelete,
    });
  },
);
