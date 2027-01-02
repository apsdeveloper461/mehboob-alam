import Link from "next/link";
import { notFound } from "next/navigation";
import { PageTitle } from "@/components/admin/panel";
import { CrmSetup } from "@/components/admin/crm/bits";
import { DeletePerson, PayoutButton, PayoutForm, PayoutList, PersonForm, PersonRuleForm, PersonSharesTable } from "@/components/admin/crm/people-ui";
import { Section, StatCard, StatGrid } from "@/components/blocks/page";
import { Separator } from "@/components/ui/separator";
import { requireAdmin } from "@/lib/auth";
import { crmConnected } from "@/lib/crm/db";
import { money, platformFee, roleLabel, type PaidRole } from "@/lib/crm/money";
import { receiptBlock } from "@/lib/crm/payouts";
import { getPerson, getRoleRules, leadsFor } from "@/lib/crm/people";
import { personMoney } from "@/lib/crm/sales";
import { stageLabel, usd } from "@/lib/crm/schema";
import { LeadAddress, PortalAccess } from "@/components/admin/crm/portal-ui";
import { mailReady } from "@/lib/crm/mail";
import { portalStatus } from "@/lib/portal/auth";
import { leadKeyMadeAt } from "@/lib/portal/push";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!crmConnected() || !Number.isSafeInteger(id)) return { title: "Person" };
  return { title: (await getPerson(id))?.name ?? "Person" };
}

export default async function PersonPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  if (!crmConnected()) return <CrmSetup />;
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id < 1) notFound();
  const person = await getPerson(id);
  if (!person) notFound();
  const [mine, rules, leads, portal, keyMadeAt] = await Promise.all([
    personMoney(id),
    getRoleRules(),
    leadsFor(person),
    portalStatus(person.email),
    person.role === "partner" ? leadKeyMadeAt(person.id) : null,
  ]);
  const platform = person.role === "platform";
  const b = mine.balance;

  return (
    <>
      <PageTitle
        title={person.name}
        actions={
          <>
            {!platform && <PayoutButton person={person} toPay={b.toPay} receipt={receiptBlock(person)} />}
            <DeletePerson person={person} />
          </>
        }
      >
        {[roleLabel(person.role), person.job_title, person.active ? "" : "not active", platform ? platformFee(person.fee_bp).toLowerCase() : ""].filter(Boolean).join(", ")}.
      </PageTitle>

      {!platform && (
        <>
          <StatGrid className="mb-6">
            <StatCard label="To pay now" value={money(b.toPay)} detail={b.ahead > 0 ? `Paid ${money(b.ahead)} ahead` : "Owed so far, less payouts"} />
            <StatCard label="Owed so far" value={money(b.owed)} detail="From client payments and delivered work" />
            <StatCard label="Paid" value={money(b.paid)} detail={`${mine.payouts.length} payout${mine.payouts.length === 1 ? "" : "s"}`} />
            <StatCard label="Still to come" value={money(b.toCome)} detail={`${money(b.earned)} earned in all`} />
          </StatGrid>
          <Section title="Their sales" description="What each sale pays them, and how much of it is owed so far." className="mb-6">
            <PersonSharesTable shares={mine.shares} />
          </Section>
          <div className="mb-6 grid items-start gap-6 lg:grid-cols-2">
            <Section title="Payouts" description="Money you paid them. Each has a numbered receipt for them.">
              <div className="flex flex-col gap-5">
                <PayoutList payouts={mine.payouts} />
                <Separator />
                <PayoutForm personId={person.id} suggested={b.toPay} receipt={receiptBlock(person)} />
              </div>
            </Section>
            <Section title="Pay rule" description="New sales copy this in. Sales already made keep the rule they had.">
              <PersonRuleForm person={person} roleRule={rules[person.role as PaidRole]} />
            </Section>
          </div>
        </>
      )}

      {person.role !== "developer" && (
        <Section title={person.role === "salesperson" ? "Leads they work" : "Leads they brought"} description={leads.length ? undefined : "Pick them on a lead's page, under People."} className="mb-6">
          {leads.length ? (
            <ul className="flex flex-col divide-y">
              {leads.map((lead) => (
                <li key={lead.id}>
                  <Link href={`/admin/crm/leads/${lead.id}`} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-2.5 hover:underline">
                    <span className="min-w-0 flex-1 font-medium">
                      {lead.name}
                      {lead.business ? `, ${lead.business}` : ""}
                    </span>
                    <span className="text-sm text-muted-foreground">{stageLabel(lead.stage)}</span>
                    {lead.value_usd > 0 && <span className="tabular-nums">{usd(lead.value_usd)}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">None yet.</p>
          )}
        </Section>
      )}

      {!platform && (
        <Section title="Portal" description="Their own dashboard at /portal, with only their leads, work and money." className="mb-6">
          <PortalAccess kind="person" id={person.id} email={person.email} on={person.portal_access} devices={portal.devices} lastSignIn={portal.lastSignIn} canEmail={mailReady()} />
        </Section>
      )}

      {person.role === "partner" && (
        <Section title="Lead address" description="A private address their own CRM, Zapier or Make sends new leads to." className="mb-6">
          <LeadAddress personId={person.id} name={person.name} madeAt={keyMadeAt} />
        </Section>
      )}

      <Section title="Details">
        <PersonForm person={person} />
      </Section>
    </>
  );
}
