"use client";

import { WarningMessage } from "@/components/ui/warning-message";
import { joinGuideTexts } from "../guide-text";
import { SavedTextCopyButton } from "./saved-text-copy-button";

type IssuedLinksNoticeProps = {
  /** この画面で発行し、まだ使える園児の案内文 */
  guideTexts: string[];
  /** 保存していない個別案内文の数（あれば、コピーの前に確かめる） */
  unsavedCount: number;
  /** 名簿にある、配布していないURLの数（画面を開き直した後の案内に使う） */
  undistributedCount: number;
  onDone: (message: string) => void;
};

const ISSUED_URLS_NOTICE =
  "発行したURLは、画面を離れると再表示できません。必要に応じて、案内文をコピーして控えてください。";
const COPIED_TEXT_HANDLING_NOTE =
  "コピーした内容は適切に管理し、配布完了後は削除してください。";

/**
 * 発行したURLの扱いの案内。
 * - 表示中のURLがある：画面を離れると再表示できないこと（注意）と、案内文の一括コピー（保存済みの個別案内文を含む）
 * - 表示中のURLがなく、未配布のURLがある：画面を閉じた後などに、未配布の分を再発行して配布を続ける手順
 */
export function IssuedLinksNotice({
  guideTexts,
  unsavedCount,
  undistributedCount,
  onDone,
}: IssuedLinksNoticeProps) {
  if (guideTexts.length > 0) {
    return (
      <div data-testid="issued-links-notice" className="flex flex-col gap-3">
        <WarningMessage data-testid="issued-links-warning">
          <p>{ISSUED_URLS_NOTICE}</p>
        </WarningMessage>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <SavedTextCopyButton
            text={joinGuideTexts(guideTexts)}
            unsavedCount={unsavedCount}
            showsUnsavedCount
            onCopied={() =>
              onDone(`${guideTexts.length}人分の案内文をコピーしました`)
            }
          >
            案内文を一括コピー（{guideTexts.length}人分）
          </SavedTextCopyButton>
          <p className="text-sm text-muted">{COPIED_TEXT_HANDLING_NOTE}</p>
        </div>
      </div>
    );
  }
  if (undistributedCount > 0) {
    return (
      <WarningMessage data-testid="issued-links-notice">
        <p>
          <span className="font-bold">
            未配布のURLが{undistributedCount}人分あります。
          </span>
          発行したURLは再表示できません。送信済みの園児に「配布済み」のチェックを付けてから、「未配布のURLを再発行」で新しいURLを発行して送ってください。
        </p>
      </WarningMessage>
    );
  }
  return null;
}
