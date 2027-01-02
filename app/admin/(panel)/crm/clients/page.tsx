import Link from "next/link";
import { UserRoundCheck } from "lucide-react";
import { PageTitle } from "@/components/admin/panel";
import { CrmSetup, CrmTabs } from "@/components/admin/crm/bits";
import { EmptyState, StatCard, StatGrid } from "@/components/blocks/page";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth";
import { count } from "@/lib/format";
import { crmConnected } from "@/lib/crm/db";
import { ClientsTable } from "@/components/admin/crm/clients-table";
import { listClients, type ClientRow } from "@/lib/crm/journey-steps";
import { todayHere, usd } from "@/lib/crm/schema";

export const metadata = { title: "Clients" };

/** Your move first, then the ones waiting on the client, then the closed ones; newest first in each. */
const rank = (c: ClientRow) => (c.journey.current === "closed" ? 2 : c.journey.next.waiting ? 1 : 0);

export default async function ClientsPage() {
  await requireAdmin();
  if (!crmConnected()) return <CrmSetup />;
  const clients = await listClients(todayHere());
  const open = clients.filter((c) => c.journey.current !== "closed");
  const yourMove = open.filter((c) => !c.journey.next.waiting);
  const due = open.reduce((sum, c) => sum + c.journey.due, 0);
  const toSign = clients.filter((c) => c.journey.contract === "sent").length;
  const ordered = [...clients].sort((a, b) => rank(a) - rank(b) || b.lead.updated_at.localeCompare(a.lead.updated_at));

  return (
    <>
      <PageTitle title="Clients">Everyone who accepted a proposal or placed an order: where they are, what they still owe and what&apos;s next. The ones waiting on you come first.</PageTitle>
      <CrmTabs current="clients" />
      {clients.length === 0 ? (
        <EmptyState
          icon={UserRoundCheck}
          title="No clients yet"
          description="A lead becomes a client when they accept a proposal, or when you log an order from Fiverr or Upwork."
          action={
            <Button asChild>
              <Link href="/admin/crm/proposals">See proposals</Link>
            </Button>
          }
        />
      ) : (
        <div className="flex flex-col gap-6">
          <StatGrid>
            <StatCard label="Open clients" value={count(open.length)} detail={`${count(clients.length - open.length)} closed`} href="/admin/crm/clients?step=open" />
            <StatCard label="Waiting on you" value={count(yourMove.length)} detail={yourMove.length ? "Their next step is yours" : "Nothing for you to do"} href="/admin/crm/clients?yours=1" />
            <StatCard label="Still to pay" value={usd(due)} detail="Across open clients" href="/admin/crm/invoices" />
            <StatCard label="Contracts to sign" value={count(toSign)} detail={toSign ? "Sent, not signed yet" : "None waiting"} href="/admin/crm/clients?contract=sent" />
          </StatGrid>
          <ClientsTable clients={ordered} />
        </div>
      )}
    </>
  );
}
