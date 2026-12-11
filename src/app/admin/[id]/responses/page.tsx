import type { Metadata } from "next";
import { ResetOnNavigation } from "@/components/ui/reset-on-navigation";
import { requireAdmin } from "@/features/auth/queries";
import { EventTabs } from "@/features/events/components/event-tabs";
import { STATUS_LABELS } from "@/features/events/status";
import { RosterEditor } from "@/features/roster/components/roster-editor";
import { RosterSummary } from "@/features/roster/components/roster-summary";
import { getRosterPermissions } from "@/features/roster/permissions";
import { getRoster } from "@/features/roster/queries";

export const metadata: Metadata = { title: "名簿・回答" };

export default async function ResponsesPage({
  params,
}: PageProps<"/admin/[id]/responses">) {
  await requireAdmin();
  const { id } = await params;
  const roster = await getRoster(id, new Date());
  const permissions = getRosterPermissions(roster.status);

  return (
    <>
      <EventTabs
        eventId={roster.eventId}
        title={roster.title}
        current="responses"
      />
      <h1 className="mb-6 text-2xl font-bold">名簿・回答</h1>
      <div className="flex flex-col gap-8">
        <RosterSummary roster={roster} />
        {!permissions.canAdd && (
          <p>
            この案件は「{STATUS_LABELS[roster.status]}
            」のため、園児を追加できません。
          </p>
        )}
        <ResetOnNavigation>
          <RosterEditor
            eventId={roster.eventId}
            roster={roster.children}
            permissions={permissions}
          />
        </ResetOnNavigation>
      </div>
    </>
  );
}
