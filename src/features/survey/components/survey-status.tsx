import { formatDateTime, formatFullDate, formatTime } from "@/lib/format";
import type { Survey } from "../queries";

/**
 * 保護者の画面：その園児の面談の案内と、案件の状態に応じた表示（requirements.md 3.17）。
 * 希望日時の入力（受付中）は工程7で加える。
 */
export function SurveyStatus({ survey }: { survey: Survey }) {
  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-6 p-4">
      <header className="flex flex-col gap-1 rounded-2xl border-t-4 border-brand bg-surface p-6 shadow-sm">
        <p className="text-sm text-muted">{survey.className}</p>
        <h1 className="text-2xl font-bold wrap-anywhere">{survey.title}</h1>
        <p className="text-lg font-bold wrap-anywhere">
          {survey.childName}さん
        </p>
      </header>
      <section
        aria-label="面談のご案内"
        className="flex flex-col gap-3 rounded-2xl bg-surface p-6 leading-relaxed shadow-sm"
      >
        <StatusBody survey={survey} />
      </section>
    </main>
  );
}

function StatusBody({ survey }: { survey: Survey }) {
  if (survey.view === "confirmed") {
    if (!survey.meeting) {
      return (
        <>
          <h2 className="text-xl font-bold">面談日時</h2>
          <p>面談の日時は、園・学校から個別にご連絡します。</p>
        </>
      );
    }
    return (
      <>
        <h2 className="text-xl font-bold">面談日時が決まりました</h2>
        <p className="text-2xl font-bold">
          {formatFullDate(survey.meeting.startsAt)}
          <br />
          {formatTime(survey.meeting.startsAt)}〜
          {formatTime(survey.meeting.endsAt)}
        </p>
      </>
    );
  }
  if (survey.view === "closed") {
    return (
      <>
        <h2 className="text-xl font-bold">回答の受付は終了しました</h2>
        <p>
          {survey.hasAnswered
            ? "ご回答ありがとうございました。日程を調整しています。決まりましたら、このURLでお知らせします。"
            : "面談の日時は、園・学校から個別にご連絡します。"}
        </p>
      </>
    );
  }
  return (
    <>
      <h2 className="text-xl font-bold">
        {survey.hasAnswered ? "✓ 回答済みです" : "希望日時をお選びください"}
      </h2>
      <p>
        回答期限：
        <span className="font-bold">
          {formatDateTime(survey.answerDeadline)}
        </span>
      </p>
      <p className="text-sm text-muted">
        希望日時を選ぶ画面は、ただいま準備中です。
      </p>
    </>
  );
}
