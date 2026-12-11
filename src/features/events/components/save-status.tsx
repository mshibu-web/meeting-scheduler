type SaveStatusProps = {
  /** 面談期間・時間帯の変更を、実施日に反映していないか */
  isUnreflected: boolean;
  hasUnsavedChanges: boolean;
};

/** 保存ボタンの上に表示する、DBへの保存の状態。 */
export function SaveStatus({
  isUnreflected,
  hasUnsavedChanges,
}: SaveStatusProps) {
  if (isUnreflected) {
    return (
      <p className="font-bold text-danger">
        <span aria-hidden="true">⚠ </span>
        面談期間・時間帯の変更が反映されていないため、保存できません。面談期間の「実施日を反映」を押してください。
      </p>
    );
  }
  if (hasUnsavedChanges) {
    return (
      <p className="font-bold">
        <span aria-hidden="true">● </span>
        まだ保存されていない変更があります
      </p>
    );
  }
  return <p className="text-muted">保存していない変更はありません</p>;
}
