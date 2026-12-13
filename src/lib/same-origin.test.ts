import { expect, test } from "vitest";
import { isSameOrigin } from "./same-origin";

const SITE = "https://example.com";

test("同じアドレスからの送信だけを通す", () => {
  expect(isSameOrigin("https://example.com", SITE)).toBe(true);
  expect(isSameOrigin("https://example.com:443", SITE)).toBe(true);
});

test("ほかのサイト・プロトコル・ポートや、Origin がない送信は断る", () => {
  for (const origin of [
    null,
    "",
    "null",
    "http://example.com",
    "https://example.com:8443",
    "https://evil.example.com",
    "https://example.com.evil.test",
    "not a url",
  ]) {
    expect(isSameOrigin(origin, SITE)).toBe(false);
  }
});
