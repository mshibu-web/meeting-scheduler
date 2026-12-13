import { expect, test } from "vitest";
import { resolveAppOrigin } from "./resolve-app-origin";

test("設定があれば、その値（パスなどを除いたアドレス）を使う", () => {
  expect(
    resolveAppOrigin({
      configured: "https://example.com/path/",
      isProduction: true,
      requestOrigin: "https://evil.example",
    }),
  ).toBe("https://example.com");
});

test("本番では、未設定や https 以外の設定をエラーにし、リクエストのアドレスを使わない", () => {
  expect(() =>
    resolveAppOrigin({
      configured: undefined,
      isProduction: true,
      requestOrigin: "https://evil.example",
    }),
  ).toThrow("APP_ORIGIN is not set");
  expect(() =>
    resolveAppOrigin({
      configured: "http://example.com",
      isProduction: true,
      requestOrigin: undefined,
    }),
  ).toThrow("https");
  expect(() =>
    resolveAppOrigin({
      configured: "not a url",
      isProduction: true,
      requestOrigin: undefined,
    }),
  ).toThrow();
});

test("開発中で未設定なら、アクセスしたアドレスを使う", () => {
  expect(
    resolveAppOrigin({
      configured: undefined,
      isProduction: false,
      requestOrigin: "http://localhost:3000",
    }),
  ).toBe("http://localhost:3000");
  expect(
    resolveAppOrigin({
      configured: "http://localhost:3000",
      isProduction: false,
      requestOrigin: undefined,
    }),
  ).toBe("http://localhost:3000");
});
