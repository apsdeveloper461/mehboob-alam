import { Section } from "@/components/blocks/page";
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
import { leadPayments, listProposals, personalLink } from "@/lib/crm/after-sale";
import { getOffer } from "@/lib/content";
import { Card, CardContent } from "@/components/ui/card";
import { dealPackages, packagesOf } from "@/lib/offer";
import Link from "next/link";
import { recordSaleAction } from "@/app/admin/money-actions";
import { SaleForm } from "@/components/admin/crm/money-ui";
import { FoldingSection } from "@/components/blocks/folding-section";
import { money } from "@/lib/crm/money";
import { leadSales, listMethods } from "@/lib/crm/sales";
import { peopleChoices } from "@/lib/crm/people";
import { PortalAccess, ProjectLinks } from "@/components/admin/crm/portal-ui";
import { Separator } from "@/components/ui/separator";
import { portalStatus } from "@/lib/portal/auth";
import { listProjectLinks } from "@/lib/portal/data";
import { ContractCard, NewContract } from "@/components/admin/documents/contract-list";
import { listContracts } from "@/lib/crm/contracts";
import { JourneyCard } from "@/components/admin/crm/journey";
import { getJourneySettings, isClient, journeyOf } from "@/lib/crm/journey-steps";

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
  const [lead, history, emails, templates, sequences, enrollments, settings, look] = await Promise.all([
    getLead(id),
    listActivities(id),
    listEmails(id),
    listTemplates(),
    listSequences(),
    leadEnrollments(id),
    getSettings(),
    getLook(),
  ]);
  const offer = await getOffer();
  if (!lead) notFound();
  const [proposals, payments, sales, methods, people, portal, projectLinks, contracts, steps] = await Promise.all([
    listProposals(id),
    leadPayments(id),
    leadSales(id),
    listMethods(),
    peopleChoices(),
    portalStatus(lead.email),
    listProjectLinks(id),
    listContracts(id),
    getJourneySettings(),
  ]);
  const showPortal = lead.stage === "won" || sales.length > 0 || lead.portal_access || projectLinks.length > 0;
  const broughtBy = people.find((p) => p.id === lead.brought_by);
  const salesperson = people.find((p) => p.id === lead.assigned_to);
  const today = todayHere();
  // The journey shows once there's a deal in play: a client, or a proposal or contract out.
  const showJourney = lead.stage !== "lost" && (isClient(lead, { proposals, sales }) || proposals.some((p) => p.status === "sent") || contracts.length > 0 || payments.length > 0);
  const journey = showJourney ? journeyOf(lead, { proposals, contracts, payments, sales }, today) : null;
  const showSale = proposals.length > 0 || payments.length > 0 || contracts.length > 0 || ["replied", "call_booked", "proposal_sent", "won"].includes(lead.stage);
  const blocked = mailReady() ? await whyNotEmail(lead, false) : "Email isn't set up yet. See Settings → Email sending.";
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
      <PageTitle title={lead.name}>{[lead.business, lead.kind, lead.country].filter(Boolean).join(", ") || `From ${sourceLabel(lead.source)}`}</PageTitle>
      <CrmTabs current="leads" />

      <Card className="mb-6">
        <CardContent className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <StagePill stage={lead.stage} />
          {lead.value_usd > 0 && <span className="text-xl font-bold">{usd(lead.value_usd)}</span>}
          {lead.call_at && <span className="font-semibold">Call {formatWhen(lead.call_at)}</span>}
          {lead.site_score != null && <span>Site check {lead.site_score}/100</span>}
          {lead.last_visit_at && <span>Last visit {formatWhen(lead.last_visit_at)}</span>}
          <span>
            Next: <DueText lead={lead} />
          </span>
          {broughtBy && (
            <Link href={`/admin/crm/people/${broughtBy.id}`} className="link">
              Brought by {broughtBy.name}
            </Link>
          )}
          {salesperson && (
            <Link href={`/admin/crm/people/${salesperson.id}`} className="link">
              Worked by {salesperson.name}
            </Link>
          )}
          <span className="ml-auto">
            <StepDone lead={lead} />
          </span>
          {contact.length > 0 && <p className="flex w-full flex-wrap gap-x-5 gap-y-1">{contact}</p>}
        </CardContent>
      </Card>
      {journey && <JourneyCard journey={journey} className="mb-6" />}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <Section title="Research">
            <ResearchPanel lead={lead} ready={agents} />
          </Section>
          {(lead.call_at || lead.call_brief || ["replied", "call_booked", "proposal_sent"].includes(lead.stage)) && (
            <Section id="brief" title="Call brief">
              <CallBrief lead={lead} ready={agents} />
            </Section>
          )}
          {showSale && (
            <Section id="proposal" title="Proposals">
              <div className="space-y-4">
                {proposals.map((p) => (
                  <ProposalCard key={p.id} proposal={p} today={today} />
                ))}
                <NewProposal leadId={lead.id} packages={packagesOf(offer).map((p) => p.name)} current={lead.package} />
              </div>
            </Section>
          )}
          {showSale && (
            <Section
              id="contracts"
              title="Contracts"
              description={
                contracts.length ? "They sign on their own page. A signed contract keeps its signature record and PDF." : "A draft appears here when they accept a proposal, or start one now."
              }
            >
              <div className="flex flex-col gap-4">
                {contracts.map((c) => (
                  <ContractCard key={c.id} contract={c} />
                ))}
                <div>
                  <NewContract leadId={lead.id} hasOpen={contracts.some((c) => c.status !== "void")} />
                </div>
              </div>
            </Section>
          )}
          {showSale && (
            <Section id="payments" title="Payments">
              <PaymentRows
                payments={payments}
                today={today}
                receipt={!mailReady() ? "Email isn't set up yet, so no receipt can be emailed." : !lead.email ? "Add their email address first to email a receipt." : null}
                tick={steps.receiptOnPaid}
              />
              <div className="mt-5 border-t border-ink/10 pt-5">
                <AddPayment leadId={lead.id} />
              </div>
            </Section>
          )}
          {(showSale || sales.length > 0) && (
            <Section
              id="sales"
              title="Sales"
              description={sales.length ? "Open a sale to see its fees, costs and what's left for you." : "Record the deal once it's closed, to work out what it really earned."}
            >
              {sales.length > 0 && (
                <ul className="mb-5 flex flex-col divide-y">
                  {sales.map((s) => (
                    <li key={s.id}>
                      <Link href={`/admin/crm/sales/${s.id}`} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-2.5 hover:underline">
                        <span className="min-w-0 flex-1 font-semibold">{s.title}</span>
                        <span className="tabular-nums">{money(s.price_cents)} sale</span>
                        <span className="tabular-nums text-muted-foreground">{money(s.money.yours)} yours</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              <FoldingSection
                title={sales.length ? "Record another sale" : "Record a sale"}
                description="It starts with your payment method's fees, your tax, and the people on this lead with their pay rules."
                defaultOpen={!sales.length && lead.stage === "won"}
              >
                <SaleForm
                  action={recordSaleAction.bind(null, lead.id)}
                  sale={{
                    title: lead.package ? `${lead.package} for ${lead.business || lead.name}` : "",
                    price_cents: sales.length ? 0 : lead.value_usd * 100,
                    closed_on: today,
                    package: lead.package,
                    payment_method_id: null,
                    note: "",
                  }}
                  methods={methods}
                  packages={packagesOf(offer).map((p) => p.name)}
                  submitLabel="Record sale"
                />
              </FoldingSection>
            </Section>
          )}
          {(lead.stage === "won" || lead.delivered_on || journey?.current === "progress" || journey?.current === "delivered") && (
            <Section id="delivered" title="After the project">
              <Delivered leadId={lead.id} deliveredOn={lead.delivered_on} today={today} emailInvoices={steps.invoiceOnDelivery} asks={steps.asksAfterDelivery} />
            </Section>
          )}
          {showPortal && (
            <Section id="portal" title="Client portal" description="Their own page at /portal: the project, payments and links below.">
              <div className="flex flex-col gap-6">
                <PortalAccess kind="lead" id={lead.id} email={lead.email} on={lead.portal_access} devices={portal.devices} lastSignIn={portal.lastSignIn} canEmail={mailReady()} />
                <Separator />
                <ProjectLinks
                  leadId={lead.id}
                  links={projectLinks.map((l) => ({ id: l.id, label: l.label, url: l.url, byDeveloper: l.added_by ? (people.find((p) => p.id === l.added_by)?.name ?? "a developer") : null }))}
                />
              </div>
            </Section>
          )}
          <LeadForm lead={lead} packages={dealPackages(offer)} people={people} />
          <Section title="Personal links">
            <PersonalLinks prices={personalLink(lead)} work={personalLink(lead, "/work")} lastVisit={lead.last_visit_at} />
          </Section>
        </div>
        <div className="space-y-6">
          <Section id="write" title={<>{replyTo ? "Reply" : "Write an email"}</>}>
            {!replyTo && !blocked && (
              <div className="mb-6 border-b border-ink/10 pb-6">
                <h3 className="mb-3 font-bold">Ask the writer agent</h3>
                <DraftWithAgent leadId={lead.id} hasEmail={Boolean(lead.email)} ready={agents} firstContact={firstContact} />
              </div>
            )}
            <ComposeEmail
              key={replyTo?.id ?? "new"}
              leadId={lead.id}
              templates={templates}
              values={fillValues(lead, settings)}
              blocked={blocked ?? undefined}
              warning={soleTraderWarning}
              replyTo={replyTo}
              look={look}
            />
          </Section>
          <Section title="Sequence">
            <SequenceControl leadId={lead.id} sequences={sequences} active={active} history={runs} />
          </Section>
          <Section title="Emails">
            <EmailList emails={emails} onReply />
          </Section>
          <Section title="Add to history">
            <NoteForm leadId={lead.id} />
          </Section>
          <Section title="History">
            <Timeline items={history} />
          </Section>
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
