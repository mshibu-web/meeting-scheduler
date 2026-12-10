import { expect, test } from "vitest";
import { withoutExpiry } from "./config";

test("ログインのCookieから、保存期限を取り除く", () => {
  expect(
    withoutExpiry({ maxAge: 3600, expires: new Date(), httpOnly: true }),
  ).toEqual({ httpOnly: true });
});

test("ログアウト時のCookieの削除は、そのまま行う", () => {
  expect(withoutExpiry({ maxAge: 0, path: "/" })).toEqual({
    maxAge: 0,
    path: "/",
  });
});
