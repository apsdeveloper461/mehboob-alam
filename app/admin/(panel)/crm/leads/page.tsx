import { PageTitle } from "@/components/admin/panel";
import { CrmSetup, CrmTabs } from "@/components/admin/crm/bits";
import { LeadsTable } from "@/components/admin/crm/leads-table";
import { requireAdmin } from "@/lib/auth";
import { crmConnected, listLeads } from "@/lib/crm/db";

export const metadata = { title: "Leads" };

export default async function LeadsPage() {
  await requireAdmin();
  if (!crmConnected()) {
    return (
      <>
        <PageTitle title="Leads" />
        <CrmSetup />
      </>
    );
  }
  const leads = await listLeads({}, 1000);

  return (
    <>
      <PageTitle title="Leads">Everyone you&rsquo;re talking to, newest change first.</PageTitle>
      <CrmTabs current="leads" />
      <LeadsTable leads={leads} />
    </>
  );
}
