"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { DialogFrame } from "@/components/ui/dialog-frame";
import { useAction } from "@/components/ui/use-action";
import { useHydrated } from "@/components/ui/use-hydrated";
import { formatSlot } from "@/lib/format";
import { moveChild } from "../actions";
import {
  formatRank,
  listMoveTargets,
  planMove,
  type ScheduleChild,
} from "../board";
import type { Schedule } from "../queries";
import { AgreementCheck, MovePreview, TargetGroup } from "./move-targets";

/** 「割り当てを外す」を選んだときの値 */
const UNASSIGN = "unassign";

type MoveDialogProps = {
  schedule: Schedule;
  /** 日時を変える園児。null なら閉じている */
  child: ScheduleChild | null;
  /**
   * 初めから選んでおく移る先（ドラッグ＆ドロップで枠に落とした場合）。
   * 選んだ状態で開くだけで、変更は「変更する」を押すまで行わない。
   */
  initialSlotId?: string;
  /** 開くたびに変わる番号。変われば、選んだ移る先と合意の確認を初めの状態に戻す */
  openCount: number;
  onClose: () => void;
};

/**
 * 面談日時の手動変更。移る先に別の園児がいれば入れ替える。
 * 変わる内容（双方の希望順位）を示し、希望外になる園児がいれば、保護者との合意の確認を必須にする。
 */
export function MoveDialog({
  schedule,
  child,
  initialSlotId,
  openCount,
  onClose,
}: MoveDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const hydrated = useHydrated();
  const [target, setTarget] = useState<string | null>(initialSlotId ?? null);
  const [isAgreed, setIsAgreed] = useState(false);
  // 開き直したら、前の選択と合意の確認を持ち越さない（表示中に状態を合わせる React の方法）。
  // key で作り直すと、開発時の effect の二重実行で、開いた直後に閉じてしまうため使わない。
  const [shownCount, setShownCount] = useState(openCount);
  if (shownCount !== openCount) {
    setShownCount(openCount);
    setTarget(initialSlotId ?? null);
    setIsAgreed(false);
  }
  const save = useAction();
  const childId = child?.id ?? null;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (childId && dialog && !dialog.open) dialog.showModal();
  }, [childId, openCount]);

  // ドラッグ＆ドロップで開いた場合は、移る先が決まっているため、変更の内容と確認だけを出す。
  const isConfirmOnly = initialSlotId !== undefined;
  const toSlotId = target === UNASSIGN ? null : target;
  const moves =
    child && target !== null
      ? planMove(schedule.children, schedule.slots, child.id, toSlotId)
      : null;
  const offPreference = moves?.filter((move) => move.isOffPreference) ?? [];
  const needsAgreement = offPreference.length > 0;
  const slotById = new Map(schedule.slots.map((slot) => [slot.id, slot]));
  const childBySlot = new Map(
    schedule.children.flatMap((c) =>
      c.assignment ? [[c.assignment.slotId, c] as const] : [],
    ),
  );

  // 移る先を変えたら、合意の確認もやり直す（希望外になる園児が変わることがあるため）。
  function chooseTarget(value: string) {
    setTarget(value);
    setIsAgreed(false);
  }

  function handleClose() {
    setTarget(null);
    setIsAgreed(false);
    save.clearError();
    onClose();
  }

  function handleSave() {
    if (!child) return;
    save.run(
      () =>
        moveChild(
          schedule.eventId,
          schedule.version,
          child.id,
          toSlotId,
          needsAgreement && isAgreed,
        ),
      () => dialogRef.current?.close(),
    );
  }

  const targets = child ? listMoveTargets(child, schedule.slots) : null;
  const current = child?.assignment;

  return (
    <DialogFrame
      dialogRef={dialogRef}
      title={
        !child
          ? "面談日時を変更"
          : isConfirmOnly
            ? `「${child.name}」さんの面談日時の変更を確認`
            : `「${child.name}」さんの面談日時を変更`
      }
      isBusy={save.pending}
      onClose={handleClose}
      actions={
        <div className="flex flex-col gap-4">
          {save.error && (
            <p role="alert" className="font-bold text-danger">
              <span aria-hidden="true">⚠ </span>
              {save.error}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-3">
            <Button
              variant="secondary"
              disabled={save.pending}
              onClick={() => dialogRef.current?.close()}
            >
              キャンセル
            </Button>
            <Button
              disabled={
                !hydrated ||
                save.pending ||
                !moves ||
                (needsAgreement && !isAgreed)
              }
              onClick={handleSave}
            >
              {save.pending ? "変更中…" : "変更する"}
            </Button>
          </div>
        </div>
      }
    >
      {isConfirmOnly && (
        <p>ドラッグ＆ドロップした内容で、面談日時を変更します。</p>
      )}
      {child && targets && !isConfirmOnly && (
        <>
          <p>
            今の日時：
            <span className="font-bold">
              {current
                ? `${formatSlot(slotById.get(current.slotId)!)}（${formatRank(current.choiceRank)}）`
                : "なし（要個別調整）"}
            </span>
          </p>
          <TargetGroup
            legend="希望した時間帯の枠"
            emptyText={
              child.hasResponded
                ? "希望した時間帯に、ほかの枠はありません。"
                : "未回答のため、希望の時間帯はありません。"
            }
            slots={targets.preferred}
            child={child}
            childBySlot={childBySlot}
            target={target}
            onChange={chooseTarget}
          />
          <TargetGroup
            legend="希望外の枠（希望した時間帯の外）"
            emptyText="ほかの面談枠はありません。"
            slots={targets.others}
            child={child}
            childBySlot={childBySlot}
            target={target}
            onChange={chooseTarget}
            groupsByDate
          />
          {current && (
            <label className="flex min-h-10 items-center gap-2">
              <input
                type="radio"
                name="move-target"
                checked={target === UNASSIGN}
                onChange={() => chooseTarget(UNASSIGN)}
                className="size-5 accent-primary"
              />
              割り当てを外す（要個別調整にする）
            </label>
          )}
        </>
      )}
      {child && moves && (
        <MovePreview moves={moves} slotById={slotById} childId={child.id} />
      )}
      {isConfirmOnly && !moves && (
        <p>
          変更する内容がありません。キャンセルして、もう一度操作してください。
        </p>
      )}
      <AgreementCheck
        offPreference={offPreference}
        isAgreed={isAgreed}
        onChange={setIsAgreed}
      />
    </DialogFrame>
  );
}
