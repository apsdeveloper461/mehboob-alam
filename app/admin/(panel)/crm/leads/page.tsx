import { PageTitle } from "@/components/admin/panel";
import { CrmSetup, CrmTabs } from "@/components/admin/crm/bits";
import { LeadsTable } from "@/components/admin/crm/leads-table";
import { requireAdmin } from "@/lib/auth";
import { crmConnected, listLeads } from "@/lib/crm/db";
import { SOURCES, STAGES, STREAMS } from "@/lib/crm/schema";

export const metadata = { title: "Leads" };

type Search = { stage?: string; source?: string; stream?: string; due?: string; unfinished?: string };

export default async function LeadsPage({ searchParams }: { searchParams: Promise<Search> }) {
  await requireAdmin();
  if (!crmConnected()) {
    return (
      <>
        <PageTitle title="Leads" />
        <CrmSetup />
      </>
    );
  }
  const params = await searchParams;
  // Links from other pages can open the table already filtered (?due=1, ?stage=replied, ?unfinished=1).
  const initial = {
    stage: STAGES.some(([s]) => s === params.stage) ? params.stage! : "",
    source: SOURCES.some(([s]) => s === params.source) ? params.source! : "",
    stream: STREAMS.some(([s]) => s === params.stream) ? params.stream! : "",
    due: params.due === "1",
    unfinished: params.unfinished === "1",
  };
  const leads = await listLeads({}, 1000);

  return (
    <>
      <PageTitle title="Leads">Everyone you&rsquo;re talking to, newest change first.</PageTitle>
      <CrmTabs current="leads" />
      <LeadsTable leads={leads} initial={initial} />
    </>
  );
}
