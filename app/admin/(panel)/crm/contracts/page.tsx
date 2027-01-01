import { CircleCheck, FilePen, Hourglass, TriangleAlert } from "lucide-react";
import { PageTitle } from "@/components/admin/panel";
import { CrmSetup } from "@/components/admin/crm/bits";
import { ContractTable } from "@/components/admin/documents/contract-list";
import { StatCard, StatGrid } from "@/components/blocks/page";
import { requireAdmin } from "@/lib/auth";
import { listAllContracts } from "@/lib/crm/contracts";
import { crmConnected } from "@/lib/crm/db";
import { todayHere } from "@/lib/crm/schema";
import { usd, waitingTooLong } from "@/lib/documents/model";

export const metadata = { title: "Contracts" };

export default async function ContractsPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  await requireAdmin();
  if (!crmConnected()) return <CrmSetup />;
  const [contracts, { show }] = await Promise.all([listAllContracts(), searchParams]);
  const month = `${todayHere().slice(0, 7)}-01`;
  const waiting = contracts.filter((c) => c.status === "sent");
  const late = waiting.filter((c) => waitingTooLong(c));
  const signed = contracts.filter((c) => c.status === "signed" && (c.signed_at ?? "").slice(0, 10) >= month);
  const drafts = contracts.filter((c) => c.status === "draft");

  return (
    <>
      <PageTitle title="Contracts">
        Agreements your clients sign on your site: what&apos;s waiting for a signature, what&apos;s signed, and drafts to check. A draft appears here when a client accepts a proposal.
      </PageTitle>
      <StatGrid className="mb-6">
        <StatCard
          icon={Hourglass}
          label="Waiting for a signature"
          value={String(waiting.length)}
          detail={`${usd(waiting.reduce((s, c) => s + c.price_usd, 0))} in all`}
          href="/admin/crm/contracts?show=waiting"
        />
        <StatCard
          icon={TriangleAlert}
          label="Unsigned after 3 days"
          value={String(late.length)}
          detail={late.length ? "A reminder waits in Approve emails" : "Nothing overdue"}
          href="/admin/crm/contracts?show=late"
        />
        <StatCard
          icon={CircleCheck}
          label="Signed this month"
          value={String(signed.length)}
          detail={`${usd(signed.reduce((s, c) => s + c.price_usd, 0))} in all`}
          href="/admin/crm/contracts?show=signed"
        />
        <StatCard icon={FilePen} label="Drafts" value={String(drafts.length)} detail="Check and send them" href="/admin/crm/contracts?show=draft" />
      </StatGrid>
      <ContractTable key={show ?? ""} contracts={contracts} initial={show ?? (waiting.length ? "waiting" : "all")} />
    </>
  );
}
