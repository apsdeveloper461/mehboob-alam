import { PageTitle } from "@/components/admin/panel";
import { CrmSetup, CrmTabs } from "@/components/admin/crm/bits";
import { SequenceEditor } from "@/components/admin/crm/email-ui";
import { requireAdmin } from "@/lib/auth";
import { crmConnected } from "@/lib/crm/db";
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
          <details key={s.id} open={open === s.id} className="mb-3 rounded-lg bg-paper p-5 md:px-7">
            <summary className="cursor-pointer text-lg font-bold">
              {s.name}{" "}
              <span className="text-base font-normal text-ink-soft">
                : {s.steps.length} steps, {c.active} running, {c.done} finished, {c.stopped} stopped
              </span>
            </summary>
            <div className="mt-5">
              <SequenceEditor sequence={s} templates={templates} />
            </div>
          </details>
        );
      })}
      <section className="mt-6 rounded-lg bg-paper p-5 md:p-7">
        <h2 className="mb-5 text-xl font-bold">New sequence</h2>
        <SequenceEditor templates={templates} />
      </section>
    </>
  );
}
