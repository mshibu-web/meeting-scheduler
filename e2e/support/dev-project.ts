import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";

const PROJECT_NAME = "meeting-scheduler-dev";

/**
 * 接続先が開発用プロジェクトであることを確かめ、公開してよい接続情報だけを返す。
 * 失敗時は、値を含まない文言だけを表示する。
 */
export function getDevProject() {
  let linked: { name?: string; ref?: string };
  let env: NodeJS.Dict<string>;
  try {
    linked = JSON.parse(
      readFileSync("supabase/.temp/linked-project.json", "utf8"),
    );
    env = parseEnv(readFileSync(".env.local", "utf8"));
  } catch {
    throw new Error("接続先の設定を読み込めません。");
  }
  const url = `https://${linked.ref}.supabase.co`;
  const publishableKey = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (
    linked.name !== PROJECT_NAME ||
    env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "") !== url ||
    !publishableKey
  ) {
    throw new Error(`接続先が ${PROJECT_NAME} だと確認できません。`);
  }
  return { url, publishableKey };
}
