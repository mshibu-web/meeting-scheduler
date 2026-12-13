import { NextResponse, type NextRequest } from "next/server";
import { findSurvey } from "@/features/survey/queries";
import {
  SURVEY_COOKIE_NAME,
  surveyCookieOptions,
} from "@/features/survey/survey-cookie";
import { isAccessTokenFormat } from "@/lib/access-token";
import { getAppOrigin } from "@/lib/app-origin";
import { isSameOrigin } from "@/lib/same-origin";

/** 本文の上限（トークン1つを送るのに十分な大きさ）。 */
const MAX_BODY_LENGTH = 200;

/** 応答は保存させない（トークンの照合の結果を、ブラウザや中継に残さない）。 */
const NO_STORE = { "Cache-Control": "no-store" };

const reject = (status: 400 | 403 | 404) =>
  NextResponse.json({ ok: false }, { status, headers: NO_STORE });

/**
 * 個別URLのトークンを照合し、Cookie に交換する（docs/design.md 6章）。
 * トークンは本文（JSON）で受け取り、URL・ログには残さない。
 * 利用できない理由（存在しない・無効化・対象外・受付前・終了）は区別せず、同じ応答にする。
 */
export async function POST(request: NextRequest) {
  // 偽サイトからの送信を断る。
  if (!isSameOrigin(request.headers.get("origin"), await getAppOrigin())) {
    return reject(403);
  }
  if (
    request.headers.get("content-type")?.split(";")[0] !== "application/json"
  ) {
    return reject(400);
  }
  // 大きな本文は、読み込む前に断る（Content-Length がない送信は、読んだ後の長さで断る）。
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_LENGTH) {
    return reject(400);
  }
  const body = await request.text();
  if (body.length > MAX_BODY_LENGTH) return reject(400);
  let token: unknown;
  try {
    token = (JSON.parse(body) as { token?: unknown } | null)?.token;
  } catch {
    return reject(400);
  }

  // 形の違う値は、DBに問い合わせずに断る（応答は利用できない場合と同じ）。
  if (!isAccessTokenFormat(token)) return reject(404);
  const survey = await findSurvey(token);
  if (!survey) return reject(404);

  const response = NextResponse.json(
    { ok: true, linkId: survey.linkId },
    { headers: NO_STORE },
  );
  response.cookies.set(
    SURVEY_COOKIE_NAME,
    token,
    surveyCookieOptions(survey.linkId),
  );
  return response;
}
