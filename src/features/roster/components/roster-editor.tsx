"use client";

import { SuccessMessage } from "@/components/ui/success-message";
import { useFeedback } from "@/components/ui/use-feedback";
import type { RosterPermissions } from "../permissions";
import type { RosterChild } from "../queries";
import { AddChildrenForm } from "./add-children-form";
import { ChildRow } from "./child-row";

/** 操作の結果を表示する場所。園児の行は、園児のIDで表す。 */
type FeedbackTarget = "add" | "list" | `child-${string}`;

type RosterEditorProps = {
  eventId: string;
  roster: RosterChild[];
  permissions: RosterPermissions;
};

/** 園児の登録と、名簿の一覧。 */
export function RosterEditor({
  eventId,
  roster,
  permissions,
}: RosterEditorProps) {
  const feedback = useFeedback<FeedbackTarget>();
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
            existingNames={roster.map((child) => child.name)}
            message={feedback.feedbackOf("add")}
            onAdded={(count) =>
              feedback.showFeedback("add", `${count}人を登録しました`)
            }
          />
        </section>
      )}

      <section aria-labelledby="child-list" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="child-list" className="text-xl font-bold">
            名簿（{roster.length}人）
          </h2>
          {listMessage && (
            <SuccessMessage className="px-2">{listMessage}</SuccessMessage>
          )}
        </div>
        {roster.length === 0 ? (
          <p>まだ園児が登録されていません。</p>
        ) : (
          <ol className="flex flex-col divide-y divide-border rounded-lg bg-surface">
            {roster.map((child, index) => (
              <li key={child.id} className="p-3">
                <ChildRow
                  child={child}
                  number={index + 1}
                  permissions={permissions}
                  message={feedback.feedbackOf(`child-${child.id}`)}
                  onDone={(message) =>
                    feedback.showFeedback(`child-${child.id}`, message)
                  }
                  onDeleted={() =>
                    feedback.showFeedback("list", "削除しました")
                  }
                />
              </li>
            ))}
          </ol>
        )}
      </section>

      <p role="status" className="sr-only">
        {feedback.feedbackMessage}
      </p>
    </div>
  );
}
