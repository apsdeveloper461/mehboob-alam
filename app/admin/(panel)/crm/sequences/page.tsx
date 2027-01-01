import { Section } from "@/components/blocks/page";
import { PageTitle } from "@/components/admin/panel";
import { CrmSetup, CrmTabs } from "@/components/admin/crm/bits";
import { SequenceEditor } from "@/components/admin/crm/email-ui";
import { requireAdmin } from "@/lib/auth";
import { crmConnected } from "@/lib/crm/db";
import { FoldingSection } from "@/components/blocks/folding-section";
import { listSequences, listTemplates, sequenceCounts } from "@/lib/crm/email";

export const metadata = { title: "Sequences" };

export default async function SequencesPage({ searchParams }: { searchParams: Promise<{ open?: string }> }) {
  await requireAdmin();
  if (!crmConnected()) return <CrmSetup />;
  const [sequences, templates, counts] = await Promise.all([listSequences(), listTemplates(), sequenceCounts()]);
  const open = Number((await searchParams).open);
  return (
    <>
      <PageTitle title="Sequences">Emails and reminders spread over days. Start one from a lead&rsquo;s page.</PageTitle>
      <CrmTabs current="email" />
      {sequences.map((s) => {
        const c = counts[s.id] ?? { active: 0, done: 0, stopped: 0 };
        return (
          <FoldingSection key={s.id} defaultOpen={open === s.id} className="mb-3" title={s.name} description={`${s.steps.length} steps, ${c.active} running, ${c.done} finished, ${c.stopped} stopped`}>
            <SequenceEditor sequence={s} templates={templates} />
          </FoldingSection>
        );
      })}
      <Section title="New sequence" className="mt-6">
        <SequenceEditor templates={templates} />
      </Section>
    </>
  );
}
