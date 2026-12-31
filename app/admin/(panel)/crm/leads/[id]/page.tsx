import { notFound } from "next/navigation";
import { PageTitle } from "@/components/admin/panel";
import { CrmSetup, CrmTabs, DueText, StagePill } from "@/components/admin/crm/bits";
import { DeleteLead, NoteForm, StepDone, Timeline } from "@/components/admin/crm/lead-history";
import { LeadForm } from "@/components/admin/crm/lead-form";
import { requireAdmin } from "@/lib/auth";
import { crmConnected, getLead, listActivities } from "@/lib/crm/db";
import { formatWhen, sourceLabel, todayHere, usd } from "@/lib/crm/schema";
import { ComposeEmail, EmailList, SequenceControl } from "@/components/admin/crm/email-ui";
import { fillValues, getLook, getSettings, leadEnrollments, listEmails, listSequences, listTemplates, whyNotEmail } from "@/lib/crm/email";
import { isUk } from "@/lib/crm/email-schema";
import { mailReady } from "@/lib/crm/mail";
import { CallBrief, DraftWithAgent, ResearchPanel } from "@/components/admin/crm/agent-ui";
import { agentsReady } from "@/lib/crm/agents";
import { AddPayment, Delivered, NewProposal, PaymentRows, PersonalLinks, ProposalCard } from "@/components/admin/crm/sale-ui";
import { leadPayments, listProposals, personalLink, proposalUrl } from "@/lib/crm/after-sale";
import { getOffer } from "@/lib/content";
import { dealPackages, packagesOf } from "@/lib/offer";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!crmConnected() || !Number.isSafeInteger(id)) return { title: "Lead" };
  return { title: (await getLead(id))?.name ?? "Lead" };
}

export default async function LeadPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ reply?: string }> }) {
  await requireAdmin();
  if (!crmConnected()) return <CrmSetup />;
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id < 1) notFound();
  const [lead, history, emails, templates, sequences, enrollments, settings, look] = await Promise.all([getLead(id), listActivities(id), listEmails(id), listTemplates(), listSequences(), leadEnrollments(id), getSettings(), getLook()]);
  const offer = await getOffer();
  if (!lead) notFound();
  const [proposals, payments] = await Promise.all([listProposals(id), leadPayments(id)]);
  const today = todayHere();
  const showSale = proposals.length > 0 || payments.length > 0 || ["replied", "call_booked", "proposal_sent", "won"].includes(lead.stage);
  const blocked = mailReady() ? await whyNotEmail(lead, false) : "Email isn't set up yet. See Sales → Email.";
  const replyId = Number((await searchParams).reply);
  const replyTo = emails.find((e) => e.id === replyId && e.direction === "in");
  const names = new Map(sequences.map((s) => [s.id, s.name]));
  const runs = enrollments.map((enrollment) => ({ enrollment, name: names.get(enrollment.sequence_id) ?? "A deleted sequence" }));
  const active = runs.find((r) => r.enrollment.status === "active");
  const agents = agentsReady();
  const firstContact = !emails.some((e) => e.direction === "out" && e.status !== "draft" && e.status !== "rejected");
  const soleTraderWarning = lead.sole_trader && isUk(lead.country) ? "UK sole trader: write only if they asked or agreed to hear from you. Sequences are off for them." : undefined;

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
        {lead.site_score != null && <span>Site check {lead.site_score}/100</span>}
        {lead.last_visit_at && <span>Last visit {formatWhen(lead.last_visit_at)}</span>}
        <span>
          Next: <DueText lead={lead} />
        </span>
        <span className="ml-auto">
          <StepDone lead={lead} />
        </span>
        {contact.length > 0 && <p className="flex w-full flex-wrap gap-x-5 gap-y-1">{contact}</p>}
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <section className="rounded-lg bg-paper p-5 md:p-7">
            <h2 className="mb-4 text-xl font-bold">Research</h2>
            <ResearchPanel lead={lead} ready={agents} />
          </section>
          {(lead.call_at || lead.call_brief || ["replied", "call_booked", "proposal_sent"].includes(lead.stage)) && (
            <section id="brief" className="rounded-lg bg-paper p-5 md:p-7">
              <h2 className="mb-4 text-xl font-bold">Call brief</h2>
              <CallBrief lead={lead} ready={agents} />
            </section>
          )}
          {showSale && (
            <section id="proposal" className="rounded-lg bg-paper p-5 md:p-7">
              <h2 className="mb-4 text-xl font-bold">Proposals</h2>
              <div className="space-y-4">
                {proposals.map((p) => (
                  <ProposalCard key={p.id} proposal={p} url={proposalUrl(p)} agents={agents} />
                ))}
                <NewProposal leadId={lead.id} packages={packagesOf(offer).map((p) => p.name)} current={lead.package} />
              </div>
            </section>
          )}
          {showSale && (
            <section id="payments" className="rounded-lg bg-paper p-5 md:p-7">
              <h2 className="mb-2 text-xl font-bold">Payments</h2>
              <PaymentRows payments={payments} today={today} />
              <div className="mt-5 border-t border-ink/10 pt-5">
                <AddPayment leadId={lead.id} />
              </div>
            </section>
          )}
          {(lead.stage === "won" || lead.delivered_on) && (
            <section className="rounded-lg bg-paper p-5 md:p-7">
              <h2 className="mb-4 text-xl font-bold">After the project</h2>
              <Delivered leadId={lead.id} deliveredOn={lead.delivered_on} today={today} />
            </section>
          )}
          <LeadForm lead={lead} packages={dealPackages(offer)} />
          <section className="rounded-lg bg-paper p-5 md:p-7">
            <h2 className="mb-4 text-xl font-bold">Personal links</h2>
            <PersonalLinks prices={personalLink(lead)} work={personalLink(lead, "/work")} lastVisit={lead.last_visit_at} />
          </section>
        </div>
        <div className="space-y-6">
          <section id="write" className="rounded-lg bg-paper p-5 md:p-7">
            <h2 className="mb-4 text-xl font-bold">{replyTo ? "Reply" : "Write an email"}</h2>
            {!replyTo && !blocked && (
              <div className="mb-6 border-b border-ink/10 pb-6">
                <h3 className="mb-3 font-bold">Ask the writer agent</h3>
                <DraftWithAgent leadId={lead.id} hasEmail={Boolean(lead.email)} ready={agents} firstContact={firstContact} />
              </div>
            )}
            <ComposeEmail key={replyTo?.id ?? "new"} leadId={lead.id} templates={templates} values={fillValues(lead, settings)} blocked={blocked ?? undefined} warning={soleTraderWarning} replyTo={replyTo} look={look} />
          </section>
          <section className="rounded-lg bg-paper p-5 md:p-7">
            <h2 className="mb-4 text-xl font-bold">Sequence</h2>
            <SequenceControl leadId={lead.id} sequences={sequences} active={active} history={runs} />
          </section>
          <section className="rounded-lg bg-paper p-5 md:p-7">
            <h2 className="mb-4 text-xl font-bold">Emails</h2>
            <EmailList emails={emails} onReply />
          </section>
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
