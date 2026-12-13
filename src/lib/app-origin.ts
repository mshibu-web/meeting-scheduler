import "server-only";
import { headers } from "next/headers";
import { resolveAppOrigin } from "./resolve-app-origin";

/** 個別URLに使うサイトのアドレス。判定の条件は resolveAppOrigin を参照。 */
export async function getAppOrigin(): Promise<string> {
  const isProduction = process.env.NODE_ENV === "production";
  const configured = process.env.APP_ORIGIN;
  // 開発中で未設定の場合だけ、リクエストのアドレスを読む。
  const requestOrigin =
    configured || isProduction ? undefined : await readRequestOrigin();
  return resolveAppOrigin({ configured, isProduction, requestOrigin });
}

async function readRequestOrigin(): Promise<string> {
  const requestHeaders = await headers();
  const host = requestHeaders.get("host") ?? "localhost:3000";
  const protocol = requestHeaders.get("x-forwarded-proto") ?? "http";
  return `${protocol}://${host}`;
}
