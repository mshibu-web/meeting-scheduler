import { createHash } from "node:crypto";
import { expect, test } from "vitest";
import {
  createAccessToken,
  hashAccessToken,
  isAccessTokenFormat,
} from "./access-token";

test("トークンは43文字のURLで使える文字で、毎回異なる", () => {
  const tokens = new Set<string>();
  for (let i = 0; i < 1000; i++) {
    const { token } = createAccessToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    tokens.add(token);
  }
  expect(tokens.size).toBe(1000);
});

test("ハッシュはトークンのSHA-256（16進数64文字）で、トークンそのものを含まない", () => {
  const { token, tokenHash } = createAccessToken();
  expect(tokenHash).toMatch(/^[0-9a-f]{64}$/);
  expect(tokenHash).toBe(createHash("sha256").update(token).digest("hex"));
  expect(tokenHash).not.toContain(token);
  expect(hashAccessToken(token)).toBe(tokenHash);
});

test("トークンの形は、作ったトークンだけを通し、ほかは断る", () => {
  expect(isAccessTokenFormat(createAccessToken().token)).toBe(true);
  const valid = "a".repeat(43);
  expect(isAccessTokenFormat(valid)).toBe(true);
  for (const value of [
    "",
    "a".repeat(42),
    "a".repeat(44),
    `${"a".repeat(42)}=`,
    `${"a".repeat(42)}+`,
    `${"a".repeat(42)}/`,
    `${"a".repeat(42)}\n`,
    ` ${"a".repeat(42)}`,
    `${"a".repeat(42)}あ`,
    "%41".repeat(14) + "a",
  ]) {
    expect(isAccessTokenFormat(value)).toBe(false);
  }
  for (const value of [
    undefined,
    null,
    43,
    ["a".repeat(43)],
    { token: valid },
  ]) {
    expect(isAccessTokenFormat(value)).toBe(false);
  }
});
