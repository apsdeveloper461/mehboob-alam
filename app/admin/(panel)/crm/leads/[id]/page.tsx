import { notFound } from "next/navigation";
import { PageTitle } from "@/components/admin/panel";
import { CrmSetup, CrmTabs, DueText, StagePill } from "@/components/admin/crm/bits";
import { DeleteLead, NoteForm, StepDone, Timeline } from "@/components/admin/crm/lead-history";
import { LeadForm } from "@/components/admin/crm/lead-form";
import { requireAdmin } from "@/lib/auth";
import { crmConnected, getLead, listActivities } from "@/lib/crm/db";
import { formatWhen, sourceLabel, usd } from "@/lib/crm/schema";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!crmConnected() || !Number.isSafeInteger(id)) return { title: "Lead" };
  return { title: (await getLead(id))?.name ?? "Lead" };
}

export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  if (!crmConnected()) return <CrmSetup />;
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id < 1) notFound();
  const [lead, history] = await Promise.all([getLead(id), listActivities(id)]);
  if (!lead) notFound();

  const contact = [
    lead.email && (
      <a key="e" className="link" href={`mailto:${lead.email}`}>
        {lead.email}
      </a>
    ),
    lead.phone && (
      <a key="p" className="link" href={`https://wa.me/${lead.phone.replace(/[^0-9]/g, "")}`} target="_blank" rel="noopener">
        {lead.phone} on WhatsApp
      </a>
    ),
    lead.link && (
      <a key="l" className="link" href={lead.link} target="_blank" rel="noopener noreferrer">
        {lead.link.replace(/^https?:\/\/(www\.)?/, "").slice(0, 40)}
      </a>
    ),
  ].filter(Boolean);

  return (
    <>
      <PageTitle title={lead.name}>
        {[lead.business, lead.kind, lead.country].filter(Boolean).join(", ") || `From ${sourceLabel(lead.source)}`}
      </PageTitle>
      <CrmTabs current="leads" />

      <section className="mb-6 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-lg bg-paper p-5 md:p-7">
        <StagePill stage={lead.stage} />
        {lead.value_usd > 0 && <span className="text-xl font-bold">{usd(lead.value_usd)}</span>}
        {lead.call_at && <span className="font-semibold">Call {formatWhen(lead.call_at)}</span>}
        <span>
          Next: <DueText lead={lead} />
        </span>
        <span className="ml-auto">
          <StepDone lead={lead} />
        </span>
        {contact.length > 0 && <p className="flex w-full flex-wrap gap-x-5 gap-y-1">{contact}</p>}
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <LeadForm lead={lead} />
        <div className="space-y-6">
          <section className="rounded-lg bg-paper p-5 md:p-7">
            <h2 className="mb-4 text-xl font-bold">Add to history</h2>
            <NoteForm leadId={lead.id} />
          </section>
          <section className="rounded-lg bg-paper p-5 md:p-7">
            <h2 className="mb-4 text-xl font-bold">History</h2>
            <Timeline items={history} />
          </section>
          <p className="px-1 text-sm text-ink-soft">
            Added {formatWhen(lead.created_at)} from {sourceLabel(lead.source)}.
          </p>
          <div className="px-1">
            <DeleteLead lead={lead} />
          </div>
        </div>
      </div>
    </>
  );
}
