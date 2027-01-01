import { Section } from "@/components/blocks/page";
import { PageTitle } from "@/components/admin/panel";
import { CrmSetup, CrmTabs } from "@/components/admin/crm/bits";
import { StarterSet, TemplateEditor } from "@/components/admin/crm/email-ui";
import { requireAdmin } from "@/lib/auth";
import { crmConnected } from "@/lib/crm/db";
import { getLook, listTemplates } from "@/lib/crm/email";
import { FoldingSection } from "@/components/blocks/folding-section";
import { mailReady } from "@/lib/crm/mail";

export const metadata = { title: "Email templates" };

export default async function TemplatesPage() {
  await requireAdmin();
  if (!crmConnected()) return <CrmSetup />;
  const [templates, look] = await Promise.all([listTemplates(), getLook()]);
  const canSend = mailReady();
  return (
    <>
      <PageTitle title="Email templates">Write once, see it in your brand frame as you type, then use it from any lead or in a sequence. Keep it short: one person to another, one link at most.</PageTitle>
      <CrmTabs current="email" />
      {templates.length === 0 && (
        <Section title="Start quickly" className="mb-6">
          <StarterSet />
        </Section>
      )}
      <Section title="New template" className="mb-6">
        <TemplateEditor look={look} canSend={canSend} />
      </Section>
      {templates.map((t) => (
        <FoldingSection key={t.id} className="mb-3" title={t.name} description={t.subject}>
          <TemplateEditor template={t} look={look} canSend={canSend} />
        </FoldingSection>
      ))}
    </>
  );
}
