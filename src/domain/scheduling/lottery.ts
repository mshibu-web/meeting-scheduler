import { createHash } from "node:crypto";

/**
 * 園児をくじの順に並べる。同じ条件の答えが複数あるときだけ、この順番を使う。
 * くじ番号はシードと園児IDだけで決まるため、回答順や他の園児の増減に影響されない。
 */
export function sortByLottery<T extends { childId: string }>(
  children: readonly T[],
  seed: string,
): T[] {
  return children
    .map((child) => ({ child, ticket: drawTicket(seed, child.childId) }))
    .sort((a, b) => (a.ticket < b.ticket ? -1 : 1))
    .map(({ child }) => child);
}

function drawTicket(seed: string, childId: string): string {
  return createHash("sha256").update(`${seed}:${childId}`).digest("hex");
}
