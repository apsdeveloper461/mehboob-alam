import Link from "next/link";
import { notFound } from "next/navigation";
import { PageTitle } from "@/components/admin/panel";
import { CrmSetup } from "@/components/admin/crm/bits";
import { ProposalEditor } from "@/components/admin/documents/proposal-editor";
import { ProposalStatus } from "@/components/admin/documents/proposal-list";
import { requireAdmin } from "@/lib/auth";
import { agentsReady } from "@/lib/crm/agents";
import { getProposal, proposalFill, proposalUrl } from "@/lib/crm/after-sale";
import { crmConnected, getLead } from "@/lib/crm/db";
import { mailReady } from "@/lib/crm/mail";
import { todayHere } from "@/lib/crm/schema";
import { fillDoc } from "@/lib/documents/fill";
import { docBrand, getDocTemplates } from "@/lib/documents/store";

export const metadata = { title: "Proposal" };

export default async function ProposalPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  if (!crmConnected()) return <CrmSetup />;
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const proposal = await getProposal(id);
  if (!proposal) notFound();
  const [lead, { look, details }, templates] = await Promise.all([getLead(proposal.lead_id), docBrand(), getDocTemplates()]);
  if (!lead) notFound();
  const values = await proposalFill(proposal, lead);
  const mail = { subject: fillDoc(templates.proposal_email.subject, values), body: fillDoc(templates.proposal_email.body, values) };
  const canSend = !mailReady() ? "mail-off" : !lead.email ? "Add their email address on the lead first." : null;
  const today = todayHere();

  return (
    <>
      <PageTitle title={proposal.title}>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <ProposalStatus proposal={proposal} today={today} />
          <span>
            For{" "}
            <Link href={`/admin/crm/leads/${lead.id}#proposal`} className="font-medium text-foreground underline-offset-4 hover:underline">
              {[lead.name, lead.business].filter(Boolean).join(", ")}
            </Link>
          </span>
          {canSend === "mail-off" && proposal.status === "draft" && <span>Email isn&apos;t set up yet: mark it as sent, then share their link and the PDF yourself.</span>}
        </span>
      </PageTitle>
      <ProposalEditor
        id={proposal.id}
        proposal={proposal}
        client={{ name: lead.name, business: lead.business, email: lead.email }}
        look={look}
        details={details}
        today={today}
        url={proposalUrl(proposal)}
        mail={mail}
        canSend={canSend}
        agents={agentsReady()}
      />
    </>
  );
}
