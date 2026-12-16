import type { Metadata } from "next";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { MessagePage } from "@/components/ui/message-page";
import { SurveyStatus } from "@/features/survey/components/survey-status";
import {
  REOPEN_DETAIL,
  REOPEN_TITLE,
  UNAVAILABLE_DETAIL,
  UNAVAILABLE_TITLE,
} from "@/features/survey/messages";
import { findSurvey } from "@/features/survey/queries";
import { SURVEY_COOKIE_NAME } from "@/features/survey/survey-cookie";

export const metadata: Metadata = {
  title: "面談日程のご案内",
  robots: { index: false, follow: false },
};

/**
 * 保護者の画面（S07〜S09）。表示のたびに Cookie のトークンをハッシュにしてDBと照合するため、
 * 再発行・対象外・終了は、すぐに反映される。
 */
export default async function SurveyPage({
  params,
}: PageProps<"/survey/[linkId]">) {
  const { linkId } = await params;
  const token = (await cookies()).get(SURVEY_COOKIE_NAME)?.value;
  if (!token) {
    return (
      <MessagePage title={REOPEN_TITLE}>
        <p>{REOPEN_DETAIL}</p>
      </MessagePage>
    );
  }
  // Next.js は表示とは別に、先読み用の描画も行い、途中で打ち切る。園児の情報をそこに含めず、
  // 打ち切りをDBのエラーとして記録しないよう、この先は実際の表示のときだけ実行する。
  await io();
  const survey = await findSurvey(token);
  // 別の園児の Cookie（パスの指定をすり抜けた場合など）では表示しない。
  if (!survey || survey.linkId !== linkId) {
    return (
      <MessagePage title={UNAVAILABLE_TITLE}>
        <p>{UNAVAILABLE_DETAIL}</p>
      </MessagePage>
    );
  }
  return <SurveyStatus survey={survey} />;
}
