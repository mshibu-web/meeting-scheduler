type SlotShortageWarningProps = { slotCount: number; neededCount: number };

/** 人数に対して面談枠が足りないときの警告（URLの配布前に気づけるようにする）。 */
export function SlotShortageWarning({
  slotCount,
  neededCount,
}: SlotShortageWarningProps) {
  const shortage = neededCount - slotCount;
  if (shortage <= 0) return null;
  return (
    <div className="rounded-lg border-2 border-danger p-3">
      <p className="text-lg font-bold text-danger">
        <span aria-hidden="true">⚠ </span>
        面談枠が{shortage}枠足りません
      </p>
      <p className="text-sm">
        対象{neededCount}人に対して{slotCount}
        枠です。実施日や時間帯を追加してください。
      </p>
    </div>
  );
}
