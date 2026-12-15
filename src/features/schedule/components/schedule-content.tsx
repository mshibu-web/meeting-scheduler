import { ButtonLink } from "@/components/ui/button";
import { SuccessMessage } from "@/components/ui/success-message";
import { hasReached } from "@/domain/datetime/expiry";
import { EndedNotice } from "@/features/events/components/ended-notice";
import { formatDateTime } from "@/lib/format";
import type { Schedule } from "../queries";
import { ScheduleBoard } from "./schedule-board";
import { StartAdjustingSection } from "./start-adjusting-section";

/** 日程調整の画面：案件の状態に応じて、調整の開始・調整結果・確定した日程を切り替える。 */
export function ScheduleContent({
  schedule,
  now,
}: {
  schedule: Schedule;
  now: Date;
}) {
  switch (schedule.status) {
    case "preparing":
      return (
        <p>回答の受付を開始し、回答締切を過ぎてから、日程を調整できます。</p>
      );
    case "collecting":
      if (!hasReached(schedule.answerDeadline, now)) {
        return (
          <p>
            回答締切（{formatDateTime(schedule.answerDeadline)}
            ）を過ぎてから、日程を調整できます。
          </p>
        );
      }
      return (
        <StartAdjustingSection
          eventId={schedule.eventId}
          childCount={schedule.children.length}
          unansweredCount={
            schedule.children.filter((child) => !child.hasResponded).length
          }
        />
      );
    case "adjusting":
      return <ScheduleBoard schedule={schedule} isEditable />;
    case "confirmed":
      return (
        <div className="flex flex-col gap-6">
          <div className="flex flex-wrap items-center gap-3">
            <SuccessMessage className="px-3 py-1">
              日程を確定しました。保護者は個別URLから確定した日時を確認できます。
            </SuccessMessage>
            <ButtonLink href={`/admin/${schedule.eventId}/print`}>
              日程表を印刷する
            </ButtonLink>
          </div>
          <ScheduleBoard schedule={schedule} isEditable={false} />
        </div>
      );
    case "ended":
      return <EndedSchedule schedule={schedule} />;
  }
}

/** 終了した後も、個人情報を削除するまでは、管理者だけが見られる（変更はできない）。 */
function EndedSchedule({ schedule }: { schedule: Schedule }) {
  const hasAssignment = schedule.children.some((child) => child.assignment);
  return (
    <div className="flex flex-col gap-6">
      <EndedNotice purgeAt={schedule.purgeAt} />
      {schedule.isConfirmed ? (
        <div>
          <ButtonLink href={`/admin/${schedule.eventId}/print`}>
            日程表を印刷する
          </ButtonLink>
        </div>
      ) : (
        <p>
          日程を確定する前に終了しました。
          {hasAssignment
            ? "次の日程は、確定していない途中の内容です。"
            : "回答は「名簿・回答」で確認できます。"}
        </p>
      )}
      {hasAssignment && (
        <ScheduleBoard schedule={schedule} isEditable={false} />
      )}
    </div>
  );
}
