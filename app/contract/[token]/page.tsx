import { notFound } from "next/navigation";
import { FileDownIcon } from "lucide-react";
import { DocumentSheet } from "@/components/documents/sheet";
import { isAdmin } from "@/lib/auth";
import { contractByToken, contractDoc, contractViewed, currentFingerprint } from "@/lib/crm/contracts";
import { crmConnected, getLead } from "@/lib/crm/db";
import { formatDay } from "@/lib/crm/schema";
import { palette } from "@/lib/documents/look";
import { docBrand } from "@/lib/documents/store";
import { SignContract } from "./sign";

export const metadata = { title: "Agreement", robots: { index: false, follow: false } };

/** The page a client gets from a contract email: the agreement in your document look, a PDF, and Sign. */
export default async function ContractPage({ params }: { params: Promise<{ token: string }> }) {
  if (!crmConnected()) notFound();
  const { token } = await params;
  const contract = await contractByToken(token);
  if (!contract || contract.status === "draft") notFound();
  // Opening your own link to check it doesn't count as the client reading it.
  if (!(await isAdmin())) await contractViewed(contract);
  const [lead, { look, details }] = await Promise.all([getLead(contract.lead_id), docBrand()]);
  const [model, fingerprint] = await Promise.all([contractDoc(contract, lead), contract.status === "sent" ? currentFingerprint(contract) : Promise.resolve("")]);
  const c = palette(look);
  const card = `mx-auto mt-6 w-full max-w-[820px] border bg-white px-[7%] py-8 ${look.rounded ? "rounded-2xl" : "rounded-sm"}`;

  return (
    <main className="min-h-dvh px-3 pb-20 pt-6 sm:px-6 sm:pt-10" style={{ background: c.panel, color: c.ink, colorScheme: "light" }} data-theme="light">
      <div className="mx-auto mb-4 flex w-full max-w-[820px] justify-end">
        <a
          href={`/contract/${token}/pdf`}
          className={`inline-flex items-center gap-2 border bg-white px-4 py-2 text-sm font-semibold ${look.rounded ? "rounded-lg" : "rounded-sm"}`}
          style={{ borderColor: c.line, color: c.ink }}
        >
          <FileDownIcon className="size-4" aria-hidden="true" />
          {contract.status === "signed" ? "Download the signed PDF" : "Download the PDF"}
        </a>
      </div>
      <DocumentSheet model={model} look={look} details={details} />
      <section aria-labelledby="sign-heading" className={card} style={{ borderColor: c.line }}>
        <h2 id="sign-heading" className="text-2xl font-extrabold">
          {contract.status === "signed" ? "Signed" : contract.status === "void" ? "No longer in force" : "Sign the agreement"}
        </h2>
        <div className="mt-4 text-lg">
          {contract.status === "signed" ? (
            <p role="status">
              Signed by {contract.signer_name}
              {contract.signed_at ? ` on ${formatDay(contract.signed_at.slice(0, 10))}` : ""}. Thank you. The signed PDF above is your copy; the signature record at the end shows when it was signed.
            </p>
          ) : contract.status === "void" ? (
            <p>This agreement was replaced or cancelled, so it can&apos;t be signed. Reply to my email and I&apos;ll send the current one.</p>
          ) : (
            <>
              <p className="mb-6" style={{ color: c.soft }}>
                Read it through, then type your name to sign. If anything should change, reply to my email before signing and I&apos;ll update it.
              </p>
              <SignContract token={contract.token} fingerprint={fingerprint} ink={c.ink} line={c.line} soft={c.soft} />
            </>
          )}
        </div>
      </section>
    </main>
  );
}
