type SlotShortageWarningProps = { slotCount: number; childCount: number };

/** 園児の数に対して面談枠が足りないときの警告（URLの配布前に気づけるようにする）。 */
export function SlotShortageWarning({
  slotCount,
  childCount,
}: SlotShortageWarningProps) {
  if (slotCount >= childCount) return null;
  return (
    <p className="font-bold text-danger">
      <span aria-hidden="true">⚠ </span>
      面談枠が足りません（園児{childCount}人に対して{slotCount}個）。
    </p>
  );
}
