import type { EventStatus } from "@/features/events/status";

export type RosterPermissions = {
  /** 園児の追加と、対象外の設定・解除 */
  canAdd: boolean;
  /** 名前の誤字の修正 */
  canRename: boolean;
  /** 削除（受付開始後は、対象外にする） */
  canDelete: boolean;
  /** 個別URLの発行・再発行と、配布済みの記録 */
  canIssueLinks: boolean;
};

/** 案件の状態ごとに、名簿でできる操作（DB関数の検査と同じ範囲。docs/design.md 5章）。 */
export function getRosterPermissions(status: EventStatus): RosterPermissions {
  return {
    canAdd: ["preparing", "collecting", "adjusting"].includes(status),
    canRename: status !== "ended",
    canDelete: status === "preparing",
    canIssueLinks: status !== "ended",
  };
}
