import { notFound } from "next/navigation";
import { FileDownIcon } from "lucide-react";
import { DocumentSheet } from "@/components/documents/sheet";
import { isAdmin } from "@/lib/auth";
import { crmConnected } from "@/lib/crm/db";
import { payoutByToken, payoutDoc, payoutViewed } from "@/lib/crm/payouts";
import { getPerson } from "@/lib/crm/people";
import { palette } from "@/lib/documents/look";
import { docBrand } from "@/lib/documents/store";

export const metadata = { title: "Payout receipt", robots: { index: false, follow: false } };

/** The page someone you paid gets from their receipt email: the receipt, a PDF, and where the proof is. */
export default async function PayoutReceiptPage({ params }: { params: Promise<{ token: string }> }) {
  if (!crmConnected()) notFound();
  const { token } = await params;
  const payout = await payoutByToken(token);
  if (!payout) notFound();
  const person = await getPerson(payout.person_id);
  if (!person) notFound();
  // Opening your own link to check it doesn't count as them reading it.
  if (!(await isAdmin())) await payoutViewed(payout);
  const [{ look, details }, model] = await Promise.all([docBrand(), payoutDoc(payout, person)]);
  const c = palette(look);
  const card = `mx-auto mt-6 w-full max-w-[820px] border bg-white px-[7%] py-8 ${look.rounded ? "rounded-2xl" : "rounded-sm"}`;
  const button = `inline-flex items-center gap-2 border bg-white px-4 py-2 text-sm font-semibold ${look.rounded ? "rounded-lg" : "rounded-sm"}`;

  return (
    <main className="min-h-dvh px-3 pb-20 pt-6 sm:px-6 sm:pt-10" style={{ background: c.panel, color: c.ink, colorScheme: "light" }} data-theme="light">
      <div className="mx-auto mb-4 flex w-full max-w-[820px] justify-end">
        <a href={`/payout/${token}/pdf`} className={button} style={{ borderColor: c.line, color: c.ink }}>
          <FileDownIcon className="size-4" aria-hidden="true" />
          Download the receipt
        </a>
      </div>
      <DocumentSheet model={model} look={look} details={details} />
      {payout.proof_path && (
        <section aria-labelledby="proof-heading" className={card} style={{ borderColor: c.line }}>
          <h2 id="proof-heading" className="text-2xl font-extrabold">
            Proof of payment
          </h2>
          <p className="mt-4 text-lg" style={{ color: c.soft }}>
            {payout.sent_at ? "It came with the email that sent you this receipt." : "I kept a copy of the transfer."}
            {person.portal_access
              ? ` You can ${payout.sent_at ? "also " : ""}open it in your portal, once you're signed in.`
              : ` Ask me if you need ${payout.sent_at ? "it again" : "a copy"}.`}
          </p>
          {person.portal_access && (
            <a href={`/portal/payouts/${payout.id}/proof`} className={`${button} mt-5`} style={{ borderColor: c.line, color: c.ink }}>
              Open it in your portal
            </a>
          )}
        </section>
      )}
    </main>
  );
}
