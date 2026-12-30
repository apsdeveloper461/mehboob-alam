import { PageTitle } from "@/components/admin/panel";
import { CrmSetup, CrmTabs } from "@/components/admin/crm/bits";
import { PipelineBoard } from "@/components/admin/crm/pipeline-board";
import { requireAdmin } from "@/lib/auth";
import { crmConnected, listLeads } from "@/lib/crm/db";

export const metadata = { title: "Pipeline" };

/** Won and lost deals older than this drop off the board, so it stays about what's in play. */
const CLOSED_DAYS = 45;

export default async function PipelinePage() {
  await requireAdmin();
  if (!crmConnected()) {
    return (
      <>
        <PageTitle title="Pipeline" />
        <CrmSetup />
      </>
    );
  }
  const since = Date.now() - CLOSED_DAYS * 86_400_000;
  const leads = (await listLeads({}, 1000)).filter((l) => (l.stage !== "won" && l.stage !== "lost") || Date.parse(l.stage_changed_at) > since);
  return (
    <>
      <PageTitle title="Pipeline">Drag a card to move it, or use the menu on the card. Won and lost deals stay here for {CLOSED_DAYS} days.</PageTitle>
      <CrmTabs current="pipeline" />
      <PipelineBoard leads={leads} />
    </>
  );
}
