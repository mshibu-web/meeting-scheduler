import { WarningMessage } from "@/components/ui/warning-message";

type SlotShortageNoticeProps = {
  slotCount: number;
  neededCount: number;
  /** 回答の受付を開始した後か（面談設定を変えられないため、解消の方法が変わる） */
  isStarted: boolean;
};

/**
 * 人数に対して面談枠が足りないときの注意。
 * 準備中は、URLの配布前に気づけるよう、枠の追加を案内する。
 * 受付開始後は、対象外にすることと、日程調整での個別の対応を案内する（希望外の日時への自動の割り当てはしない）。
 */
export function SlotShortageNotice({
  slotCount,
  neededCount,
  isStarted,
}: SlotShortageNoticeProps) {
  const shortage = neededCount - slotCount;
  if (shortage <= 0) return null;
  return (
    <WarningMessage data-testid="slot-shortage">
      <p>
        <span className="font-bold">面談枠が{shortage}枠足りません。</span>
        対象{neededCount}人に対して{slotCount}枠です。
        {isStarted
          ? SLOT_SHORTAGE_REMEDY_AFTER_START
          : "実施日や時間帯を追加してください。"}
      </p>
    </WarningMessage>
  );
}

/** 受付開始後の枠不足の解消の方法（名簿への追加の前の確認でも使う）。 */
export const SLOT_SHORTAGE_REMEDY_AFTER_START =
  "辞退などの園児を「対象外」にするか、割り当てられなかった園児を日程調整で個別に対応してください。希望外の日時に自動で割り当てることはありません。";
