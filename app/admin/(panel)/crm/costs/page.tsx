import Link from "next/link";
import { CalendarSync, CalendarDays, Receipt, Repeat } from "lucide-react";
import { PageTitle } from "@/components/admin/panel";
import { CrmSetup } from "@/components/admin/crm/bits";
import { AddCostButton, CostsTable } from "@/components/admin/crm/costs-ui";
import { StatCard, StatGrid } from "@/components/blocks/page";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth";
import { chargesIn, listCosts, monthlyNow } from "@/lib/crm/costs";
import { crmConnected } from "@/lib/crm/db";
import { money } from "@/lib/crm/money";
import { todayHere } from "@/lib/crm/schema";

export const metadata = { title: "Business costs" };

export default async function CostsPage() {
  await requireAdmin();
  if (!crmConnected()) return <CrmSetup />;
  const costs = await listCosts();
  const today = todayHere();
  const sum = (from: string) => chargesIn(costs, { from, to: today }, today).reduce((total, c) => total + c.amount, 0);
  const running = costs.filter((c) => c.repeats === "monthly" && (!c.ended_on || c.ended_on >= today));

  return (
    <>
      <PageTitle
        title="Business costs"
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/admin/reports/money">Money report</Link>
            </Button>
            <AddCostButton />
          </>
        }
      >
        Tools, subscriptions and other things the business pays for that belong to no one sale. The Money report takes them off your share, so you see what you really keep.
      </PageTitle>
      <StatGrid className="mb-6">
        <StatCard icon={CalendarDays} label="Paid this month" value={money(sum(`${today.slice(0, 7)}-01`))} detail="Monthly costs count on the day they're paid" />
        <StatCard icon={Repeat} label="Each month now" value={money(monthlyNow(costs, today))} detail={`${running.length} monthly cost${running.length === 1 ? "" : "s"} still paid`} />
        <StatCard icon={CalendarSync} label="Paid this year" value={money(sum(`${today.slice(0, 4)}-01-01`))} detail={`Since 1 January ${today.slice(0, 4)}`} />
        <StatCard icon={Receipt} label="Costs on record" value={String(costs.length)} detail="Once and monthly" />
      </StatGrid>
      <CostsTable costs={costs} />
    </>
  );
}
