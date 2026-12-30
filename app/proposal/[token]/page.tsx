import { notFound } from "next/navigation";
import { StarMark } from "@/components/site/star-mark";
import { isAdmin } from "@/lib/auth";
import { paymentParts, PLAN_LABEL, proposalByToken, proposalViewed } from "@/lib/crm/after-sale";
import { crmConnected, getLead } from "@/lib/crm/db";
import { formatDay } from "@/lib/crm/schema";
import { AnswerProposal } from "./answer";

export const metadata = { title: "Proposal", robots: { index: false, follow: false } };

const money = (usd: number) => `$${usd.toLocaleString("en-US")}`;

/** The page a client gets from a proposal email: what, when, how much, and an Accept button. */
export default async function ProposalPage({ params }: { params: Promise<{ token: string }> }) {
  if (!crmConnected()) notFound();
  const proposal = await proposalByToken((await params).token);
  if (!proposal || proposal.status === "draft" || proposal.status === "withdrawn") notFound();
  // Opening your own link to check it doesn't count as the client reading it.
  if (!(await isAdmin())) await proposalViewed(proposal);
  const lead = await getLead(proposal.lead_id);
  const parts = paymentParts(proposal.price_usd, proposal.payment_plan);
  const expired = proposal.status === "sent" && Boolean(proposal.valid_until) && proposal.valid_until! < new Date().toISOString().slice(0, 10);

  return (
    <main className="shell max-w-4xl pb-24 pt-10 md:pt-16">
      <p className="text-lg text-ink-soft">Proposal for {[lead?.name, lead?.business].filter(Boolean).join(", ")}</p>
      <h1 className="display mt-3 text-[clamp(2.4rem,9vw,4.5rem)] leading-[1.02]">{proposal.title}</h1>
      {proposal.intro && <p className="mt-8 max-w-[60ch] whitespace-pre-line text-xl leading-relaxed">{proposal.intro}</p>}

      <section aria-labelledby="scope-heading" className="mt-14">
        <h2 id="scope-heading" className="display-sm text-3xl">
          What you get
        </h2>
        <ul className="mt-6 space-y-3 text-lg">
          {proposal.scope.map((line) => (
            <li key={line} className="flex gap-3">
              <StarMark className="mt-1.5 size-4 shrink-0" />
              {line}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="price-heading" className="mt-14 grid gap-8 border-y border-line py-10 md:grid-cols-2">
        <div>
          <h2 id="price-heading" className="text-lg text-ink-soft">
            Fixed price
          </h2>
          <p className="display mt-1 text-6xl tabular-nums">{money(proposal.price_usd)}</p>
          {proposal.timeline && <p className="mt-2 text-lg">Ready in {proposal.timeline}</p>}
        </div>
        <div>
          <h3 className="text-lg text-ink-soft">How it&apos;s paid</h3>
          <p className="mt-1 text-lg font-semibold">{PLAN_LABEL[proposal.payment_plan]}</p>
          <ul className="mt-3 space-y-1 text-lg">
            {parts.map((p) => (
              <li key={p.label} className="flex justify-between gap-6">
                <span>{p.label}</span>
                <span className="tabular-nums">{money(p.amount)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-ink-soft">You own the code and the accounts once it&apos;s paid for. Invoices come by email; nothing is charged on this page.</p>
        </div>
      </section>

      <section className="mt-12">
        {proposal.status === "accepted" ? (
          <p role="status" className="text-xl">
            Accepted by {proposal.accepted_name}
            {proposal.accepted_at ? ` on ${formatDay(proposal.accepted_at.slice(0, 10))}` : ""}. Thank you. The first invoice is on its way.
          </p>
        ) : proposal.status === "declined" ? (
          <p className="text-xl">You said no to this one. If something should change, just reply to my email.</p>
        ) : expired ? (
          <p className="text-xl">This proposal ended on {formatDay(proposal.valid_until!)}. Reply to my email and I&apos;ll send a fresh one.</p>
        ) : (
          <>
            {proposal.valid_until && <p className="mb-6 text-lg text-ink-soft">Open until {formatDay(proposal.valid_until)}.</p>}
            <AnswerProposal token={proposal.token} />
          </>
        )}
      </section>
    </main>
  );
}
