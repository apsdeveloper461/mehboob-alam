import { Section } from "@/components/blocks/page";
import { PageTitle } from "@/components/admin/panel";
import { CrmSetup, CrmTabs } from "@/components/admin/crm/bits";
import { Bookmarklet, ImportForm } from "@/components/admin/crm/agent-ui";
import { requireAdmin } from "@/lib/auth";
import { crmConnected } from "@/lib/crm/db";
import { absolute } from "@/lib/site";

export const metadata = { title: "Add leads faster" };

export default async function ImportPage() {
  await requireAdmin();
  if (!crmConnected()) return <CrmSetup />;
  return (
    <>
      <PageTitle title="Add leads faster">Bring in a list you made, or add the page you&rsquo;re looking at in one click.</PageTitle>
      <CrmTabs current="leads" />
      <Section title="Import a CSV file" description="Columns are matched by name: name, company, email, phone, country, website or LinkedIn, time zone, note. Leads whose email or website is already in the CRM are skipped. Only import people you found yourself, not bought lists." className="mb-6">
        <ImportForm />
      </Section>
      <Section title="Add to CRM button">
        <Bookmarklet origin={absolute("/").replace(/\/$/, "")} />
      </Section>
    </>
  );
}
