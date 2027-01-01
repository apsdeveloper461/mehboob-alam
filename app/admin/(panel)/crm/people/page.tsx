import Link from "next/link";
import { PageTitle } from "@/components/admin/panel";
import { CrmSetup } from "@/components/admin/crm/bits";
import { AddPersonButton, PeopleTable, type PersonRow } from "@/components/admin/crm/people-ui";
import { StatCard, StatGrid } from "@/components/blocks/page";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth";
import { crmConnected } from "@/lib/crm/db";
import { balance, describeRule, money, platformFee } from "@/lib/crm/money";
import { getRoleRules, listPeople, ruleFor } from "@/lib/crm/people";
import { peopleMoney } from "@/lib/crm/sales";
import { todayHere } from "@/lib/crm/schema";

export const metadata = { title: "Team and partners" };

export default async function PeoplePage() {
  await requireAdmin();
  if (!crmConnected()) return <CrmSetup />;
  const [people, moneyByPerson, rules] = await Promise.all([listPeople(), peopleMoney(), getRoleRules()]);
  const month = todayHere().slice(0, 7);

  const rows: PersonRow[] = people.map((p) => {
    const pay = ruleFor(p, rules);
    return {
      id: p.id,
      name: p.name,
      email: p.email,
      role: p.role,
      job_title: p.job_title,
      active: p.active,
      fee_bp: p.fee_bp,
      pay: p.role === "platform" ? platformFee(p.fee_bp) : pay.rule ? `${pay.own ? "Own rule: " : ""}${describeRule(pay.rule)}` : "No pay rule yet",
      balance: moneyByPerson.get(p.id)?.balance ?? balance([], []),
    };
  });
  const all = [...moneyByPerson.values()];
  const toPay = all.reduce((sum, m) => sum + m.balance.toPay, 0);
  const toCome = all.reduce((sum, m) => sum + m.balance.toCome, 0);
  const paidThisMonth = all.flatMap((m) => m.payouts).filter((p) => p.paid_on.startsWith(month)).reduce((sum, p) => sum + p.amount_cents, 0);
  const active = people.filter((p) => p.active && p.role !== "platform").length;
  const noRule = (["partner", "salesperson", "developer"] as const).filter((role) => !rules[role].rule && people.some((p) => p.role === role && !p.rule));

  return (
    <>
      <PageTitle
        title="Team and partners"
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/admin/crm/pay-rules">Roles and pay rules</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/admin/crm/payouts">Payouts</Link>
            </Button>
            <AddPersonButton />
          </>
        }
      >
        Everyone who earns from your sales: partners who bring clients, salespeople who close them, developers and helpers you hire, and platforms that take a fee.
      </PageTitle>
      <StatGrid className="mb-6">
        <StatCard label="To pay now" value={money(toPay)} detail="Owed from sales so far" href="/admin/crm/payouts" />
        <StatCard label="Paid this month" value={money(paidThisMonth)} detail="Payouts you recorded" />
        <StatCard label="Still to come" value={money(toCome)} detail="Owed once clients pay or work is delivered" />
        <StatCard label="People working with you" value={String(active)} detail="Active, not counting platforms" />
      </StatGrid>
      {noRule.length > 0 && (
        <p className="mb-6 rounded-lg bg-muted px-4 py-3">
          No pay rule yet for {noRule.map((r) => (r === "developer" ? "developers" : `${r}s`)).join(" and ")}, so they earn nothing on new sales.{" "}
          <Link href="/admin/crm/pay-rules" className="link">
            Set the rules
          </Link>
        </p>
      )}
      <PeopleTable people={rows} />
    </>
  );
}
