import { createHash } from "node:crypto";
import { expect, test } from "vitest";
import { createAccessToken, hashAccessToken } from "./access-token";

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
