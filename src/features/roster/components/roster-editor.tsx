"use client";

import { useCallback, useState } from "react";
import { SuccessMessage } from "@/components/ui/success-message";
import { useFeedback } from "@/components/ui/use-feedback";
import { useUnsavedWarning } from "@/components/ui/use-unsaved-warning";
import { IssuedLinksNotice } from "@/features/links/components/issued-links-notice";
import { LinkToolbar } from "@/features/links/components/link-toolbar";
import {
  LEAVE_WITH_PERSONAL_EDITS_MESSAGE,
  LEAVE_WITH_UNSAVED_PERSONAL_MESSAGE,
  LEAVE_WITH_URLS_MESSAGE,
} from "@/features/links/components/messages";
import {
  useIssuedLinks,
  type IssuedGuide,
} from "@/features/links/components/use-issued-links";
import { GuideTemplateEditor } from "@/features/links/components/guide-template-editor";
import { countLinkStates } from "@/features/links/targets";
import type { RosterPermissions } from "../permissions";
import type { Roster } from "../queries";
import { matchesResponseFilter, type ResponseFilter } from "../summary";
import { AddChildrenForm } from "./add-children-form";
import { ChildRow } from "./child-row";
import { ResponseFilterControl } from "./response-filter";

/** 「個別案内」の列の説明（1か所だけに出す）。 */
const GUIDE_HINT = "案内文をコピーし、保護者への連絡にご利用ください。";

/** 絞り込みで、名前を修正中の行が消えるときの確認。 */
const HIDE_RENAMING_MESSAGE =
  "保存していない園児名の変更があります。絞り込みを切り替えると、変更は失われます。切り替えますか？";

/** 操作の結果を表示する場所。園児の行は、園児のIDで表す。 */
type FeedbackTarget = "add" | "list" | "links" | `child-${string}`;

type RosterEditorProps = {
  roster: Roster;
  permissions: RosterPermissions;
};

/** 園児の登録、個別URLの発行・配布、名簿の一覧。 */
export function RosterEditor({ roster, permissions }: RosterEditorProps) {
  const { eventId, children } = roster;
  const feedback = useFeedback<FeedbackTarget>();
  const [hasDraft, setHasDraft] = useState(false);
  const [isEditingGuide, setIsEditingGuide] = useState(false);
  // 名前の修正は複数の行で同時に開けるため、変更のある園児のIDで持つ。
  const [renamingIds, setRenamingIds] = useState<readonly string[]>([]);
  const changeNameDirty = useCallback((childId: string, isDirty: boolean) => {
    setRenamingIds((ids) => {
      const others = ids.filter((id) => id !== childId);
      return isDirty ? [...others, childId] : others;
    });
  }, []);
  const [onlyUndistributed, setOnlyUndistributed] = useState(false);
  const [responseFilter, setResponseFilter] = useState<ResponseFilter>("all");
  // 回答は受付開始後に届くため、準備中は回答で絞り込まない。
  const canFilterResponses = roster.status !== "preparing";
  const links = useIssuedLinks({
    eventId,
    eventTitle: roster.title,
    answerDeadline: roster.answerDeadline,
    guideTemplate: roster.guideTemplate,
  });
  const guides = new Map(
    children.map((child) => [child.id, links.guideOf(child)] as const),
  );
  const issuedGuides = [...guides.values()].filter((guide) => guide !== null);
  const unsavedCount = issuedGuides.filter((guide) => guide.isDirty).length;
  useUnsavedWarning(
    hasDraft ||
      isEditingGuide ||
      renamingIds.length > 0 ||
      issuedGuides.length > 0,
    leaveMessageOf(issuedGuides, unsavedCount),
  );

  const counts = countLinkStates(children);
  // 配布の対象は、対象外を除いた園児。
  const targetCount = children.filter((child) => !child.isExcluded).length;

  const matchesFilters = (
    child: Roster["children"][number],
    filters: { onlyUndistributed: boolean; responseFilter: ResponseFilter },
  ) =>
    (!filters.onlyUndistributed ||
      (!child.isExcluded && child.linkState !== "distributed")) &&
    (!canFilterResponses ||
      matchesResponseFilter(child, filters.responseFilter));
  const filters = { onlyUndistributed, responseFilter };
  const showChild = (child: Roster["children"][number]) =>
    matchesFilters(child, filters);

  /** 絞り込みを変える。修正中の名前が行ごと消える場合だけ、先に確認する。 */
  function changeFilters(changes: Partial<typeof filters>) {
    const next = { ...filters, ...changes };
    const losesRenaming = children.some(
      (child) => renamingIds.includes(child.id) && !matchesFilters(child, next),
    );
    if (losesRenaming && !window.confirm(HIDE_RENAMING_MESSAGE)) return;
    setOnlyUndistributed(next.onlyUndistributed);
    setResponseFilter(next.responseFilter);
  }

  const hasVisibleChild = children.some(showChild);
  const listMessage = feedback.feedbackOf("list");

  return (
    <div className="flex flex-col gap-8">
      {permissions.canAdd && (
        <section aria-labelledby="add-children" className="flex flex-col gap-3">
          <h2 id="add-children" className="text-xl font-bold">
            園児を登録
          </h2>
          <AddChildrenForm
            eventId={eventId}
            existingNames={children.map((child) => child.name)}
            message={feedback.feedbackOf("add")}
            onAdded={(count) =>
              feedback.showFeedback("add", `${count}人を登録しました`)
            }
            onDraftChange={setHasDraft}
            slotCapacity={
              roster.status === "preparing"
                ? null
                : { slotCount: roster.slotCount, activeCount: targetCount }
            }
          />
        </section>
      )}

      {permissions.canIssueLinks && children.length > 0 && (
        <section aria-labelledby="links" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h2 id="links" className="text-xl font-bold">
              個別URL
            </h2>
            {feedback.feedbackOf("links") && (
              <SuccessMessage className="px-2">
                {feedback.feedbackOf("links")}
              </SuccessMessage>
            )}
          </div>
          <LinkToolbar
            roster={children}
            isPreparing={roster.status === "preparing"}
            onlyUndistributed={onlyUndistributed}
            onFilterChange={(value) =>
              changeFilters({ onlyUndistributed: value })
            }
            onIssue={links.issue}
            onDone={(message) => feedback.showFeedback("links", message)}
          />
          <GuideTemplateEditor
            eventId={eventId}
            eventTitle={roster.title}
            answerDeadline={roster.answerDeadline}
            savedTemplate={roster.guideTemplate}
            sampleChildName={
              children.find((child) => !child.isExcluded)?.name ?? "山田 花子"
            }
            onDirtyChange={setIsEditingGuide}
          />
          <IssuedLinksNotice
            guideTexts={issuedGuides.map((guide) => guide.text)}
            unsavedCount={unsavedCount}
            undistributedCount={counts.undistributed}
            onDone={(message) => feedback.showFeedback("links", message)}
          />
        </section>
      )}

      <section aria-labelledby="child-list" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <h2 id="child-list" className="text-xl font-bold">
            名簿（{children.length}人）
          </h2>
          {permissions.canIssueLinks && children.length > 0 && (
            <p className="font-bold">
              配布済み {counts.distributed}／{targetCount}人
            </p>
          )}
          {listMessage && (
            <SuccessMessage className="px-2">{listMessage}</SuccessMessage>
          )}
          {canFilterResponses && children.length > 0 && (
            <div className="sm:ml-auto">
              <ResponseFilterControl
                value={responseFilter}
                onChange={(value) => changeFilters({ responseFilter: value })}
              />
            </div>
          )}
        </div>
        {children.length === 0 ? (
          <p>まだ園児が登録されていません。</p>
        ) : (
          <>
            {permissions.canIssueLinks && (
              // 表の見出しを出さないスマホでは、ここに1回だけ示す。
              <p className="text-sm text-muted sm:hidden">{GUIDE_HINT}</p>
            )}
            <table className="w-full rounded-lg bg-surface max-sm:block">
              <thead className="max-sm:sr-only">
                <tr className="border-b border-divider text-left text-sm">
                  <th scope="col" className="px-3 py-2 pl-12">
                    園児名
                  </th>
                  <th scope="col" className="w-px px-3 py-2 whitespace-nowrap">
                    個別案内
                    {permissions.canIssueLinks && (
                      <span className="block text-xs font-normal text-muted">
                        {GUIDE_HINT}
                      </span>
                    )}
                  </th>
                  <th
                    scope="col"
                    className="w-px px-3 py-2 text-center whitespace-nowrap"
                  >
                    配布済み
                  </th>
                  <th scope="col" className="w-px px-3 py-2 text-right">
                    操作
                  </th>
                </tr>
              </thead>
              {children.map(
                (child, index) =>
                  showChild(child) && (
                    <ChildRow
                      key={child.id}
                      child={child}
                      number={index + 1}
                      permissions={permissions}
                      message={feedback.feedbackOf(`child-${child.id}`)}
                      onDone={(message) =>
                        feedback.showFeedback(`child-${child.id}`, message)
                      }
                      onDeleted={() => {
                        links.forgetPersonal(child.id);
                        feedback.showFeedback("list", "削除しました");
                      }}
                      onExcluded={() => links.forgetPersonal(child.id)}
                      onNameDirtyChange={changeNameDirty}
                      link={
                        permissions.canIssueLinks
                          ? {
                              guide: guides.get(child.id) ?? null,
                              onDraftChange: (draft) =>
                                links.setDraft(child, draft),
                              onSaveDraft: () => links.saveDraft(child),
                              onIssue: () => links.issue([child.id]),
                            }
                          : null
                      }
                    />
                  ),
              )}
            </table>
            {!hasVisibleChild && <p>該当する園児はいません。</p>}
          </>
        )}
      </section>

      <p role="status" className="sr-only">
        {feedback.feedbackMessage}
      </p>
    </div>
  );
}

/** 画面を離れる前の確認の文（表示中のURLがなければ、既定の文を使う）。 */
function leaveMessageOf(
  issuedGuides: IssuedGuide[],
  unsavedCount: number,
): string | undefined {
  if (issuedGuides.length === 0) return undefined;
  if (unsavedCount > 0) return LEAVE_WITH_UNSAVED_PERSONAL_MESSAGE;
  if (issuedGuides.some((guide) => guide.personalText !== undefined)) {
    return LEAVE_WITH_PERSONAL_EDITS_MESSAGE;
  }
  return LEAVE_WITH_URLS_MESSAGE;
}
