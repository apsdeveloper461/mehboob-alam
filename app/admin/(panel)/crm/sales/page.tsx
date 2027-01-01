import Link from "next/link";
import { PageTitle } from "@/components/admin/panel";
import { CrmSetup } from "@/components/admin/crm/bits";
import { SalesTable } from "@/components/admin/crm/money-ui";
import { StatCard, StatGrid } from "@/components/blocks/page";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth";
import { crmConnected } from "@/lib/crm/db";
import { money } from "@/lib/crm/money";
import { listSales } from "@/lib/crm/sales";
import { todayHere } from "@/lib/crm/schema";

export const metadata = { title: "Sales and profit" };

export default async function SalesPage() {
  await requireAdmin();
  if (!crmConnected()) return <CrmSetup />;
  const sales = await listSales();
  const month = todayHere().slice(0, 7);
  const thisMonth = sales.filter((s) => s.closed_on.startsWith(month));
  const total = (list: typeof sales, pick: (s: (typeof sales)[number]) => number) => list.reduce((sum, s) => sum + pick(s), 0);
  const owed = sales.filter((s) => s.owed_cents > 0);

  return (
    <>
      <PageTitle
        title="Sales and profit"
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/admin/reports/money">Money report</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/admin/crm/money">Money settings</Link>
            </Button>
          </>
        }
      >
        Every deal you closed, with its fees, taxes and costs taken off, so you see what each one really earned.
      </PageTitle>
      <StatGrid className="mb-6">
        <StatCard label="Sold this month" value={money(total(thisMonth, (s) => s.price_cents))} detail={`${thisMonth.length} sale${thisMonth.length === 1 ? "" : "s"}`} />
        <StatCard label="Net profit this month" value={money(total(thisMonth, (s) => s.money.net))} detail="After fees, taxes and costs" />
        <StatCard label="Your share this month" value={money(total(thisMonth, (s) => s.money.yours))} detail="What's left for you" />
        <StatCard label="Still to collect" value={money(total(owed, (s) => s.owed_cents))} detail={`From ${owed.length} sale${owed.length === 1 ? "" : "s"}`} />
      </StatGrid>
      <SalesTable sales={sales} />
    </>
  );
}
