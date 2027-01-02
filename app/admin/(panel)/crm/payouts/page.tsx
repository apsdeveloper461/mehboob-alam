import Link from "next/link";
import { PageTitle } from "@/components/admin/panel";
import { CrmSetup } from "@/components/admin/crm/bits";
import { PayoutButton, PayoutList } from "@/components/admin/crm/people-ui";
import { Section, StatCard, StatGrid } from "@/components/blocks/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth";
import { crmConnected } from "@/lib/crm/db";
import { money, roleLabel } from "@/lib/crm/money";
import { receiptBlock } from "@/lib/crm/payouts";
import { listPeople } from "@/lib/crm/people";
import { peopleMoney } from "@/lib/crm/sales";
import { todayHere } from "@/lib/crm/schema";

export const metadata = { title: "Payouts" };

export default async function PayoutsPage() {
  await requireAdmin();
  if (!crmConnected()) return <CrmSetup />;
  const [people, moneyByPerson] = await Promise.all([listPeople(), peopleMoney()]);
  const month = todayHere().slice(0, 7);
  const names = new Map(people.map((p) => [p.id, p.name]));
  const owed = people
    .map((person) => ({ person, balance: moneyByPerson.get(person.id)?.balance }))
    .filter((r): r is { person: (typeof people)[number]; balance: NonNullable<typeof r.balance> } => !!r.balance && r.balance.toPay > 0)
    .sort((a, b) => b.balance.toPay - a.balance.toPay);
  const payouts = [...moneyByPerson.values()].flatMap((m) => m.payouts).sort((a, b) => b.paid_on.localeCompare(a.paid_on) || b.id - a.id);
  const all = [...moneyByPerson.values()];
  const sum = (pick: (b: (typeof all)[number]["balance"]) => number) => all.reduce((total, m) => total + pick(m.balance), 0);

  return (
    <>
      <PageTitle
        title="Payouts"
        actions={
          <Button asChild variant="outline">
            <Link href="/admin/crm/people">Team and partners</Link>
          </Button>
        }
      >
        What you owe the people on your sales, and what you&apos;ve paid them. Partners and salespeople are owed as clients pay; developers once their work is delivered. Every payout gets a numbered receipt for them.
      </PageTitle>
      <StatGrid className="mb-6">
        <StatCard label="To pay now" value={money(sum((b) => b.toPay))} detail={`To ${owed.length} ${owed.length === 1 ? "person" : "people"}`} />
        <StatCard label="Paid this month" value={money(payouts.filter((p) => p.paid_on.startsWith(month)).reduce((t, p) => t + p.amount_cents, 0))} detail="Payouts you recorded" />
        <StatCard label="Paid in all" value={money(sum((b) => b.paid))} detail={`${payouts.length} payout${payouts.length === 1 ? "" : "s"}`} />
        <StatCard label="Still to come" value={money(sum((b) => b.toCome))} detail="Owed once clients pay or work is delivered" />
      </StatGrid>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Section title="To pay now">
          {owed.length ? (
            <ul className="flex flex-col divide-y">
              {owed.map(({ person, balance }) => (
                <li key={person.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                  <span className="flex min-w-0 flex-1 flex-col">
                    <Link href={`/admin/crm/people/${person.id}`} className="font-medium hover:underline">
                      {person.name}
                    </Link>
                    <span className="text-sm text-muted-foreground">
                      <Badge variant="secondary">{roleLabel(person.role)}</Badge>
                    </span>
                  </span>
                  <span className="tabular-nums font-semibold">{money(balance.toPay)}</span>
                  <PayoutButton person={person} toPay={balance.toPay} receipt={receiptBlock(person)} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">Nobody is owed anything right now.</p>
          )}
        </Section>
        <Section title="Paid">
          <PayoutList payouts={payouts.slice(0, 100)} names={names} />
        </Section>
      </div>
    </>
  );
}
