"use client";

import { useEffect, useRef } from "react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { WarningMessage } from "@/components/ui/warning-message";
import { formatDateTime } from "@/lib/format";
import { startCollecting } from "../actions";

type StartCollectingSectionProps = {
  eventId: string;
  answerDeadline: Date;
  slotCount: number;
  /** 対象外を除いた園児の数 */
  childCount: number;
  /** 開始できない理由（getStartBlockers）。あればボタンを出さず、理由を示す。 */
  blockers: string[];
  /** 面談設定に保存していない変更があるか（あれば、保存を先に案内する） */
  hasUnsavedSettings: boolean;
};

const SECTION_ID = "start-collecting";

/** 面談設定の画面の「回答受付の開始」。 */
export function StartCollectingSection({
  eventId,
  answerDeadline,
  slotCount,
  childCount,
  blockers,
  hasUnsavedSettings,
}: StartCollectingSectionProps) {
  const sectionRef = useRef<HTMLElement>(null);
  useEffect(() => {
    // ダッシュボードの「次にやること」から来た場合。読み込み中の表示の後に現れるため、
    // ブラウザの # への移動では届かない。
    if (window.location.hash === `#${SECTION_ID}`) {
      sectionRef.current?.scrollIntoView();
    }
  }, []);
  return (
    <section
      ref={sectionRef}
      id={SECTION_ID}
      aria-labelledby="start-collecting-heading"
      className="flex scroll-mt-4 flex-col items-start gap-3"
    >
      <h2 id="start-collecting-heading" className="text-xl font-bold">
        回答受付の開始
      </h2>
      <p>
        開始すると、配布した個別URLから保護者が回答できるようになります。開始後は、日程と回答条件を変更できません。
      </p>
      {hasUnsavedSettings ? (
        // 開始するのは保存済みの設定のため、編集中の内容と食い違わないよう先に保存してもらう。
        <WarningMessage>
          <p className="font-bold">
            面談設定を保存してから、回答受付を開始してください。
          </p>
        </WarningMessage>
      ) : blockers.length > 0 ? (
        <WarningMessage>
          <p className="font-bold">次の理由で、まだ開始できません。</p>
          <ul className="mt-1 list-disc pl-6">
            {blockers.map((blocker) => (
              <li key={blocker}>{blocker}</li>
            ))}
          </ul>
        </WarningMessage>
      ) : (
        <ConfirmDialog
          triggerLabel="回答受付を開始"
          title="回答の受付を開始しますか？"
          confirmLabel="開始する"
          pendingLabel="開始中…"
          onConfirm={() => startCollecting(eventId)}
        >
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            <dt>回答締切</dt>
            <dd className="font-bold">{formatDateTime(answerDeadline)}</dd>
            <dt>面談枠</dt>
            <dd className="font-bold">{slotCount}枠</dd>
            <dt>対象の園児</dt>
            <dd className="font-bold">{childCount}人</dd>
          </dl>
          <WarningMessage>
            <p>
              開始後は、日程や回答条件などの面談設定を変更できません。園児の追加・対象外は、開始後もできます。
            </p>
          </WarningMessage>
        </ConfirmDialog>
      )}
    </section>
  );
}
