import { describe, expect, test } from "vitest";
import { toLoginErrorMessage } from "./login-error";
import { loginSchema } from "./schema";

describe("ログインの入力検証", () => {
  const valid = { email: "user@example.com", password: "dummy" };

  test("正しい入力を受け付け、メールアドレスの前後の空白を除く", () => {
    expect(
      loginSchema.parse({ ...valid, email: "  user@example.com " }),
    ).toEqual(valid);
  });

  test("パスワードの空白は取り除かない", () => {
    expect(loginSchema.parse({ ...valid, password: " a " }).password).toBe(
      " a ",
    );
  });

  test.each([
    ["空のメールアドレス", { email: "" }],
    ["形式の誤り", { email: "user" }],
    ["長すぎるメールアドレス", { email: `${"a".repeat(250)}@example.com` }],
    ["項目なし（メール）", { email: null }],
    ["文字以外（メール）", { email: new File([], "a") }],
    ["空のパスワード", { password: "" }],
    ["長すぎるパスワード", { password: "a".repeat(201) }],
    ["項目なし（パスワード）", { password: null }],
  ])("%s を、日本語の文言で拒否する", (_name, invalid) => {
    const result = loginSchema.safeParse({ ...valid, ...invalid });
    expect(result.error?.issues).toHaveLength(1);
    expect(result.error?.issues[0].message).toMatch(
      /メールアドレス|パスワード/,
    );
  });
});

describe("ログインのエラーの文言", () => {
  test.each([
    ["invalid_credentials", "メールアドレスまたはパスワードが違います。"],
    ["over_request_rate_limit", "5分ほど待って"],
    ["unexpected_failure", "時間をおいて"],
    [undefined, "時間をおいて"],
  ])("%s", (code, expected) => {
    expect(toLoginErrorMessage(code)).toContain(expected);
  });
});
