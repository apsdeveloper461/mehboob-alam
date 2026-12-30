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
      <section className="mb-6 rounded-lg bg-paper p-5 md:p-7">
        <h2 className="text-xl font-bold">Import a CSV file</h2>
        <p className="mt-1 mb-5 text-ink-soft">
          Columns are matched by name: name, company, email, phone, country, website or LinkedIn, time zone, note. Leads whose email or website is already in the CRM are skipped. Only import people you found yourself, not bought lists.
        </p>
        <ImportForm />
      </section>
      <section className="rounded-lg bg-paper p-5 md:p-7">
        <h2 className="mb-4 text-xl font-bold">Add to CRM button</h2>
        <Bookmarklet origin={absolute("/").replace(/\/$/, "")} />
      </section>
    </>
  );
}
