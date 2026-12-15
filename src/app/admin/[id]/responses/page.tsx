import type { Metadata } from "next";
import { ResetOnNavigation } from "@/components/ui/reset-on-navigation";
import { requireAdmin } from "@/features/auth/queries";
import { EndedNotice } from "@/features/events/components/ended-notice";
import { EventTabs } from "@/features/events/components/event-tabs";
import { FlashMessage } from "@/features/events/components/flash-message";
import { STATUS_LABELS } from "@/features/events/status";
import { RosterEditor } from "@/features/roster/components/roster-editor";
import { RosterSummary } from "@/features/roster/components/roster-summary";
import { getRosterPermissions } from "@/features/roster/permissions";
import { getRoster } from "@/features/roster/queries";

export const metadata: Metadata = { title: "名簿・回答" };

export default async function ResponsesPage({
  params,
  searchParams,
}: PageProps<"/admin/[id]/responses">) {
  await requireAdmin();
  const { id } = await params;
  const { started } = await searchParams;
  const roster = await getRoster(id, new Date());
  const permissions = getRosterPermissions(roster.status);

  return (
    <>
      <EventTabs
        eventId={roster.eventId}
        title={roster.title}
        current="responses"
      />
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">名簿・回答</h1>
        {started && (
          <FlashMessage key={String(started)} className="px-3 py-1">
            回答の受付を開始しました
          </FlashMessage>
        )}
      </div>
      <div className="flex flex-col gap-8">
        <RosterSummary roster={roster} />
        {roster.status === "ended" && <EndedNotice purgeAt={roster.purgeAt} />}
        {!permissions.canAdd && roster.status !== "ended" && (
          <p>
            この案件は「{STATUS_LABELS[roster.status]}
            」のため、園児を追加できません。
          </p>
        )}
        <ResetOnNavigation>
          <RosterEditor roster={roster} permissions={permissions} />
        </ResetOnNavigation>
      </div>
    </>
  );
}
