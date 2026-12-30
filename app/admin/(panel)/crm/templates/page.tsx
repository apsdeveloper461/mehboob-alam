import { PageTitle } from "@/components/admin/panel";
import { CrmSetup, CrmTabs } from "@/components/admin/crm/bits";
import { StarterSet, TemplateEditor } from "@/components/admin/crm/email-ui";
import { requireAdmin } from "@/lib/auth";
import { crmConnected } from "@/lib/crm/db";
import { listTemplates } from "@/lib/crm/email";

export const metadata = { title: "Email templates" };

export default async function TemplatesPage() {
  await requireAdmin();
  if (!crmConnected()) return <CrmSetup />;
  const templates = await listTemplates();
  return (
    <>
      <PageTitle title="Email templates">Short, plain emails with fill-ins. Write like one person to another; one link at most.</PageTitle>
      <CrmTabs current="email" />
      {templates.length === 0 && (
        <section className="mb-6 rounded-lg bg-paper p-5 md:p-7">
          <h2 className="mb-4 text-xl font-bold">Start quickly</h2>
          <StarterSet />
        </section>
      )}
      <section className="mb-6 rounded-lg bg-paper p-5 md:p-7">
        <h2 className="mb-5 text-xl font-bold">New template</h2>
        <TemplateEditor />
      </section>
      {templates.map((t) => (
        <details key={t.id} className="mb-3 rounded-lg bg-paper p-5 md:px-7">
          <summary className="cursor-pointer text-lg font-bold">
            {t.name} <span className="text-base font-normal text-ink-soft">: {t.subject}</span>
          </summary>
          <div className="mt-5">
            <TemplateEditor template={t} />
          </div>
        </details>
      ))}
    </>
  );
}
