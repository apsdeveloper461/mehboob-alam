import { PageTitle } from "@/components/admin/panel";
import { CrmSetup, CrmTabs } from "@/components/admin/crm/bits";
import { LeadForm } from "@/components/admin/crm/lead-form";
import { requireAdmin } from "@/lib/auth";
import { crmConnected } from "@/lib/crm/db";

export const metadata = { title: "Add a lead" };

export default async function NewLeadPage() {
  await requireAdmin();
  return (
    <>
      <PageTitle title="Add a lead">Only the name is needed. Fill in the rest as you learn it.</PageTitle>
      <CrmTabs current="leads" />
      {crmConnected() ? <LeadForm /> : <CrmSetup />}
    </>
  );
}
