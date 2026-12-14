import { WarningMessage } from "@/components/ui/warning-message";
import type { summarizeSchedule } from "../board";

type ScheduleSummaryProps = {
  summary: ReturnType<typeof summarizeSchedule>;
  /** 対象外の園児の数（いれば、登録人数との違いを示す） */
  excludedCount: number;
};

/** 調整の状況：対象園児数・調整済み・要個別調整・空き枠と、進み具合。 */
export function ScheduleSummary({
  summary,
  excludedCount,
}: ScheduleSummaryProps) {
  const rateText =
    summary.progressRate === null ? "−" : `${summary.progressRate}%`;
  const progressText = `調整済み ${summary.assignedCount}／${summary.targetCount}人（${rateText}）`;

  return (
    <section
      aria-label="調整の状況"
      className="flex flex-col gap-4 rounded-lg bg-surface p-4"
    >
      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <SummaryItem label="対象園児数" value={summary.targetCount} unit="人" />
        <SummaryItem label="調整済み" value={summary.assignedCount} unit="人" />
        <SummaryItem
          label="要個別調整"
          value={summary.attentionCount}
          unit="人"
        />
        <SummaryItem label="空き枠" value={summary.emptySlotCount} unit="枠" />
      </dl>
      <div className="flex flex-col gap-2">
        <p className="font-bold">{progressText}</p>
        {/* 進み具合は文字でも示し、バーは補助にする（色だけで伝えない）。 */}
        <div
          role="progressbar"
          aria-label="調整の進み具合"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={summary.progressRate ?? 0}
          aria-valuetext={progressText}
          className="h-3 w-full overflow-hidden rounded-full bg-divider"
        >
          <div
            className="h-full rounded-full bg-primary"
            style={{ width: `${summary.progressRate ?? 0}%` }}
          />
        </div>
      </div>
      {(excludedCount > 0 || summary.offPreferenceCount > 0) && (
        <p className="text-sm text-muted">
          {excludedCount > 0 &&
            `登録 ${summary.targetCount + excludedCount}人（うち対象外 ${excludedCount}人）。`}
          {summary.offPreferenceCount > 0 &&
            `希望外（手動）の割り当て ${summary.offPreferenceCount}人。`}
        </p>
      )}
      {!summary.isConsistent && (
        <WarningMessage>
          <p className="font-bold">
            表示中の内容に食い違いがあります。画面を更新してください。
          </p>
          <p>食い違いが解消するまで、日程を確定できません。</p>
        </WarningMessage>
      )}
    </section>
  );
}

function SummaryItem({
  label,
  value,
  unit,
}: {
  label: string;
  value: number;
  unit: string;
}) {
  return (
    <div className="flex flex-col items-center rounded-lg bg-background px-2 py-3">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="font-bold">
        <span className="text-3xl tabular-nums">{value}</span>
        <span className="ml-0.5">{unit}</span>
      </dd>
    </div>
  );
}
