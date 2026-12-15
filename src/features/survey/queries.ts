import "server-only";
import { z } from "zod";
import { hashAccessToken, isAccessTokenFormat } from "@/lib/access-token";
import { createServiceClient } from "@/lib/supabase/service-client";

const timeRangeSchema = {
  starts_at: z.iso.datetime({ offset: true }),
  ends_at: z.iso.datetime({ offset: true }),
};

const surveySchema = z.object({
  link_id: z.uuid(),
  child_name: z.string(),
  title: z.string(),
  class_name: z.string(),
  view: z.enum(["open", "closed", "confirmed"]),
  answer_deadline: z.iso.datetime({ offset: true }),
  meeting_minutes: z.number().int(),
  max_choices: z.number().int(),
  required_choices: z.number().int(),
  windows: z.array(z.object({ id: z.uuid(), ...timeRangeSchema })),
  choices: z.array(z.object({ window_id: z.uuid(), ...timeRangeSchema })),
  meeting: z.object(timeRangeSchema).nullable(),
});

/** 希望時間帯（開始・終了の時刻）。時間帯ごとの面談枠の数は、保護者には見せない。 */
export type SurveyWindow = { id: string; startsAt: Date; endsAt: Date };

/** 保護者の画面に出す、その園児の情報。 */
export type Survey = {
  linkId: string;
  childName: string;
  title: string;
  className: string;
  /** open：回答受付中（締切前）／closed：締切後・調整中／confirmed：日程確定 */
  view: "open" | "closed" | "confirmed";
  answerDeadline: Date;
  /** 1人あたりの面談時間（分）。時間帯の中で、この長さの面談を決める */
  meetingMinutes: number;
  /** 選べる希望の数（最大・必須） */
  maxChoices: number;
  requiredChoices: number;
  /** 選べる希望時間帯（受付中だけ。時刻の順） */
  windows: SurveyWindow[];
  /** 今の回答（第1希望から順。未回答なら空） */
  choices: SurveyWindow[];
  hasAnswered: boolean;
  /** 確定した面談の日時（日程確定で、割り当てがある場合だけ） */
  meeting: Omit<SurveyWindow, "id"> | null;
};

/**
 * トークンから、いま利用できる個別URLの情報を探す。
 * 利用できない場合（形が違う・無効化・対象外・受付前・終了など）は、理由を区別せずに null を返す。
 * DBにはトークンではなくハッシュだけを渡し、期限・状態はDB関数が読み取りのたびに確かめる。
 */
export async function findSurvey(token: string): Promise<Survey | null> {
  if (!isAccessTokenFormat(token)) return null;
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("get_survey", {
    p_token_hash: hashAccessToken(token),
  });
  if (error) {
    // 値は出さず、処理名とエラーコードだけを記録する。
    console.error("get_survey:", error.code ?? "unknown");
    throw new Error("get_survey failed");
  }
  if (data === null) return null;
  const result = surveySchema.safeParse(data);
  // 誤りの詳細には氏名などが含まれうるため、記録も表示もしない。
  if (!result.success)
    throw new Error("get_survey returned an unexpected shape");
  const parsed = result.data;
  return {
    linkId: parsed.link_id,
    childName: parsed.child_name,
    title: parsed.title,
    className: parsed.class_name,
    view: parsed.view,
    answerDeadline: new Date(parsed.answer_deadline),
    meetingMinutes: parsed.meeting_minutes,
    maxChoices: parsed.max_choices,
    requiredChoices: parsed.required_choices,
    windows: parsed.windows.map(({ id, ...range }) => toWindow(id, range)),
    choices: parsed.choices.map(({ window_id, ...range }) =>
      toWindow(window_id, range),
    ),
    hasAnswered: parsed.choices.length > 0,
    meeting: parsed.meeting && {
      startsAt: new Date(parsed.meeting.starts_at),
      endsAt: new Date(parsed.meeting.ends_at),
    },
  };
}

function toWindow(
  id: string,
  range: { starts_at: string; ends_at: string },
): SurveyWindow {
  return {
    id,
    startsAt: new Date(range.starts_at),
    endsAt: new Date(range.ends_at),
  };
}
