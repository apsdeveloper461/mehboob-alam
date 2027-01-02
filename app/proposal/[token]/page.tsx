import { notFound } from "next/navigation";
import { FileDownIcon } from "lucide-react";
import { DocumentSheet } from "@/components/documents/sheet";
import { isAdmin } from "@/lib/auth";
import { proposalByToken, proposalDoc, proposalViewed } from "@/lib/crm/after-sale";
import { crmConnected, getLead } from "@/lib/crm/db";
import { formatDay, todayHere } from "@/lib/crm/schema";
import { palette } from "@/lib/documents/look";
import { proposalExpired } from "@/lib/documents/model";
import { docBrand } from "@/lib/documents/store";
import { AnswerProposal } from "./answer";

export const metadata = { title: "Proposal", robots: { index: false, follow: false } };

/** The page a client gets from a proposal email: the proposal in your document look, a PDF, and Accept. */
export default async function ProposalPage({ params }: { params: Promise<{ token: string }> }) {
  if (!crmConnected()) notFound();
  const { token } = await params;
  const proposal = await proposalByToken(token);
  if (!proposal || proposal.status === "draft" || proposal.status === "withdrawn") notFound();
  // Opening your own link to check it doesn't count as the client reading it.
  if (!(await isAdmin())) await proposalViewed(proposal);
  const [lead, { look, details }] = await Promise.all([getLead(proposal.lead_id), docBrand()]);
  const today = todayHere();
  const model = proposalDoc(proposal, { name: lead?.name ?? "", business: lead?.business ?? "", email: lead?.email ?? "" });
  const c = palette(look);
  const expired = proposalExpired(proposal, today);
  const card = `mx-auto mt-6 w-full max-w-[820px] border bg-white px-[7%] py-8 ${look.rounded ? "rounded-2xl" : "rounded-sm"}`;

  return (
    <main className="min-h-dvh px-3 pb-20 pt-6 sm:px-6 sm:pt-10" style={{ background: c.panel, color: c.ink, colorScheme: "light" }} data-theme="light">
      <div className="mx-auto mb-4 flex w-full max-w-[820px] justify-end">
        <a
          href={`/proposal/${token}/pdf`}
          className={`inline-flex items-center gap-2 border bg-white px-4 py-2 text-sm font-semibold ${look.rounded ? "rounded-lg" : "rounded-sm"}`}
          style={{ borderColor: c.line, color: c.ink }}
        >
          <FileDownIcon className="size-4" aria-hidden="true" />
          Download the PDF
        </a>
      </div>
      <DocumentSheet model={model} look={look} details={details} />
      <section aria-labelledby="answer-heading" className={card} style={{ borderColor: c.line }}>
        <h2 id="answer-heading" className="text-2xl font-extrabold">
          {proposal.status === "accepted" ? "Accepted" : proposal.status === "declined" ? "Declined" : expired ? "This proposal has ended" : "Your answer"}
        </h2>
        <div className="mt-4 text-lg">
          {proposal.status === "accepted" ? (
            <p role="status">
              Accepted by {proposal.accepted_name}
              {proposal.accepted_at ? ` on ${formatDay(proposal.accepted_at.slice(0, 10))}` : ""}. Thank you. The agreement to sign and the first invoice come next, by email.
            </p>
          ) : proposal.status === "declined" ? (
            <p>You said no to this one. If something should change, just reply to my email.</p>
          ) : expired ? (
            <p>It was open until {formatDay(proposal.valid_until!)}. Reply to my email and I&apos;ll send a fresh one.</p>
          ) : (
            <>
              <p className="mb-6" style={{ color: c.soft }}>
                Type your name and accept to go ahead. Nothing is charged here; the first invoice comes by email.
                {proposal.valid_until ? ` Open until ${formatDay(proposal.valid_until)}.` : ""}
              </p>
              <AnswerProposal token={proposal.token} />
            </>
          )}
        </div>
      </section>
    </main>
  );
}
