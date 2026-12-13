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
