import Link from "next/link";
import { notFound } from "next/navigation";
import { PageTitle } from "@/components/admin/panel";
import { CrmSetup } from "@/components/admin/crm/bits";
import { ContractEditor } from "@/components/admin/documents/contract-editor";
import { ContractStatus } from "@/components/admin/documents/contract-list";
import { requireAdmin } from "@/lib/auth";
import { clientOf, contractFill, contractUrl, getContract } from "@/lib/crm/contracts";
import { crmConnected, getLead } from "@/lib/crm/db";
import { mailReady } from "@/lib/crm/mail";
import { todayHere } from "@/lib/crm/schema";
import { fillDoc } from "@/lib/documents/fill";
import { docBrand, getDocTemplates } from "@/lib/documents/store";

export const metadata = { title: "Contract" };

export default async function ContractPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  if (!crmConnected()) return <CrmSetup />;
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const contract = await getContract(id);
  if (!contract) notFound();
  const [lead, { look, details }, templates] = await Promise.all([getLead(contract.lead_id), docBrand(), getDocTemplates()]);
  if (!lead) notFound();
  const values = await contractFill(contract, lead);
  const mail = { subject: fillDoc(templates.contract_email.subject, values), body: fillDoc(templates.contract_email.body, values) };
  const canSend = !mailReady() ? "mail-off" : !lead.email ? "Add their email address on the lead first." : null;

  return (
    <>
      <PageTitle title={contract.title}>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <ContractStatus contract={contract} />
          <span>
            For{" "}
            <Link href={`/admin/crm/leads/${lead.id}#contracts`} className="font-medium text-foreground underline-offset-4 hover:underline">
              {[lead.name, lead.business].filter(Boolean).join(", ")}
            </Link>
          </span>
          {contract.proposal_id && (
            <Link href={`/admin/crm/proposals/${contract.proposal_id}`} className="underline-offset-4 hover:underline">
              From its proposal
            </Link>
          )}
          {canSend === "mail-off" && contract.status === "draft" && <span>Email isn&apos;t set up yet: mark it as sent, then share their link yourself.</span>}
        </span>
      </PageTitle>
      <ContractEditor id={contract.id} contract={contract} client={clientOf(lead)} look={look} details={details} today={todayHere()} url={contractUrl(contract)} mail={mail} canSend={canSend} />
    </>
  );
}
