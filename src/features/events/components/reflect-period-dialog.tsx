"use client";

import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { DialogFrame } from "@/components/ui/dialog-frame";
import { WarningMessage } from "@/components/ui/warning-message";
import { useHydrated } from "@/components/ui/use-hydrated";
import { fromJst, isValidDate } from "@/domain/datetime/jst";
import { formatDate } from "@/lib/format";
import type { Day } from "./day-fields";
import type { MeetingPeriodState } from "./use-meeting-period";

type ReflectPeriodDialogProps = { state: MeetingPeriodState };

/**
 * 「実施日を反映」のボタンと、反映の前に出すダイアログ。
 * 時間帯を変えたときは使う日を選んでもらい、期間から外れる日があれば一緒に知らせる。
 */
export function ReflectPeriodDialog({ state }: ReflectPeriodDialogProps) {
  const hydrated = useHydrated();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const { daysToRetime, daysWithBreaksOutside, removedDays } = state;
  const needsScopeChoice = daysToRetime.length > 0;

  function close() {
    dialogRef.current?.close();
  }

  function reflect(applyTimesToAll: boolean) {
    state.reflect({ applyTimesToAll });
    close();
  }

  return (
    <>
      {/* JavaScriptの準備が終わるまでは、押しても反応しないため無効にする。 */}
      <Button
        disabled={!hydrated}
        onClick={() => {
          if (state.requestReflect()) dialogRef.current?.showModal();
        }}
      >
        実施日を反映
      </Button>
      <DialogFrame
        dialogRef={dialogRef}
        title={
          needsScopeChoice
            ? "時間帯をどの日に適用しますか？"
            : "実施日を取り除きますか？"
        }
        actions={
          needsScopeChoice ? (
            // 選択肢が多く1行に収まらないため、同じ幅で縦に並べ、主な操作を一番上にする。
            <div className="flex flex-col gap-3">
              <Button onClick={() => reflect(true)}>
                すべての実施日に適用
              </Button>
              <Button variant="secondary" onClick={() => reflect(false)}>
                新しく追加する日にのみ適用
              </Button>
              <Button variant="secondary" onClick={close}>
                キャンセル
              </Button>
            </div>
          ) : (
            <div className="flex flex-wrap justify-end gap-3">
              <Button variant="secondary" onClick={close}>
                キャンセル
              </Button>
              <Button onClick={() => reflect(false)}>取り除いて反映する</Button>
            </div>
          )
        }
      >
        {needsScopeChoice && (
          <p>
            {`「すべての実施日に適用」を選ぶと、既存の${daysToRetime.length}日の開始・終了時刻が${state.period.startTime}〜${state.period.endTime}に変わります。除外時間はそのまま残ります。`}
          </p>
        )}
        {needsScopeChoice && daysWithBreaksOutside.length > 0 && (
          <WarningMessage>
            <p>
              次の日は、除外時間が新しい時間帯の外にかかります。除外時間は削除しません。
            </p>
            <DayList days={daysWithBreaksOutside} />
          </WarningMessage>
        )}
        {removedDays.length > 0 && (
          <WarningMessage>
            <p>
              {`次の${removedDays.length}日は、新しい面談期間に含まれないため取り除きます。設定した時刻と除外時間も失われます。`}
            </p>
            <DayList days={removedDays} />
          </WarningMessage>
        )}
      </DialogFrame>
    </>
  );
}

function DayList({ days }: { days: Day[] }) {
  return (
    <ul className="mt-1 max-h-40 list-disc overflow-y-auto pl-6 font-bold">
      {days.map(({ date }, index) => (
        <li key={index}>
          {isValidDate(date) ? formatDate(fromJst(date)) : "日付が未入力"}
        </li>
      ))}
    </ul>
  );
}
