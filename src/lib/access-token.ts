// 個別URLのトークン（docs/design.md 6章）。node:crypto を使うため、サーバー側でしか読み込めない。
import { createHash, randomBytes } from "node:crypto";

/** 256ビットの乱数のトークン（URLで使える43文字）と、DBに保存するハッシュを作る。 */
export function createAccessToken(): { token: string; tokenHash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, tokenHash: hashAccessToken(token) };
}

/** トークンのSHA-256ハッシュ（16進数64文字）。DBにはこれだけを渡す。 */
export function hashAccessToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/** createAccessToken が作る形（base64url の43文字）か。形の違う値は、DBに問い合わせずに断る。 */
export function isAccessTokenFormat(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value);
}
