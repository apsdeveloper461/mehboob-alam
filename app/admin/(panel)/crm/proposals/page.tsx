import { CircleCheck, Clock, FilePen, Hourglass } from "lucide-react";
import { PageTitle } from "@/components/admin/panel";
import { CrmSetup } from "@/components/admin/crm/bits";
import { ProposalTable } from "@/components/admin/documents/proposal-list";
import { StatCard, StatGrid } from "@/components/blocks/page";
import { requireAdmin } from "@/lib/auth";
import { listAllProposals } from "@/lib/crm/after-sale";
import { crmConnected } from "@/lib/crm/db";
import { todayHere } from "@/lib/crm/schema";
import { proposalState, usd } from "@/lib/documents/model";
import { addDays } from "@/lib/reports/range";

export const metadata = { title: "Proposals" };

export default async function ProposalsPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  await requireAdmin();
  if (!crmConnected()) return <CrmSetup />;
  const [proposals, { show }] = await Promise.all([listAllProposals(), searchParams]);
  const today = todayHere();
  const state = (p: (typeof proposals)[number]) => proposalState(p, today);
  const open = proposals.filter((p) => ["sent", "opened"].includes(state(p)));
  const soon = open.filter((p) => p.valid_until && p.valid_until <= addDays(today, 2));
  const month = `${today.slice(0, 7)}-01`;
  const won = proposals.filter((p) => p.status === "accepted" && (p.accepted_at ?? "").slice(0, 10) >= month);
  const drafts = proposals.filter((p) => p.status === "draft");
  const answered = proposals.filter((p) => ["accepted", "declined", "ended"].includes(state(p)));
  const rate = answered.length ? Math.round((proposals.filter((p) => p.status === "accepted").length / answered.length) * 100) : null;

  return (
    <>
      <PageTitle title="Proposals">Every proposal you&apos;ve written: what&apos;s waiting for an answer, what was accepted, and what ended. Open one to edit it, see its PDF or send it.</PageTitle>
      <StatGrid className="mb-6">
        <StatCard
          icon={Hourglass}
          label="Waiting for an answer"
          value={String(open.length)}
          detail={`${usd(open.reduce((s, p) => s + p.price_usd, 0))} in all`}
          href="/admin/crm/proposals?show=open"
        />
        <StatCard icon={Clock} label="Ending in 2 days" value={String(soon.length)} detail={soon.length ? "Follow up before they end" : "Nothing ending soon"} />
        <StatCard
          icon={CircleCheck}
          label="Accepted this month"
          value={String(won.length)}
          detail={rate === null ? `${usd(won.reduce((s, p) => s + p.price_usd, 0))} in all` : `${usd(won.reduce((s, p) => s + p.price_usd, 0))}; ${rate}% of answered ones accepted`}
          href="/admin/crm/proposals?show=accepted"
        />
        <StatCard icon={FilePen} label="Drafts" value={String(drafts.length)} detail="Not sent yet" href="/admin/crm/proposals?show=draft" />
      </StatGrid>
      <ProposalTable key={show ?? ""} proposals={proposals} today={today} initial={show ?? (open.length ? "open" : "all")} />
    </>
  );
}
