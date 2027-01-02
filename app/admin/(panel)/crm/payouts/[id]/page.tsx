import Link from "next/link";
import { notFound } from "next/navigation";
import { PageTitle } from "@/components/admin/panel";
import { CrmSetup } from "@/components/admin/crm/bits";
import { PayoutEditor } from "@/components/admin/documents/payout-editor";
import { requireAdmin } from "@/lib/auth";
import { crmConnected } from "@/lib/crm/db";
import { mailReady } from "@/lib/crm/mail";
import { money } from "@/lib/crm/money";
import { getPayout, payoutFill, payoutUrl } from "@/lib/crm/payouts";
import { getPerson } from "@/lib/crm/people";
import { formatDay } from "@/lib/crm/schema";
import { docBrand } from "@/lib/documents/store";

export const metadata = { title: "Payout receipt" };

export default async function PayoutPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  if (!crmConnected()) return <CrmSetup />;
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const payout = await getPayout(id).catch(() => null);
  if (!payout) notFound();
  const [person, { look, details }] = await Promise.all([getPerson(payout.person_id), docBrand()]);
  if (!person) notFound();
  const fill = await payoutFill(payout, person);
  const canSend = !mailReady() ? "mail-off" : !person.email ? "Add their email address on their page first." : null;

  return (
    <>
      <PageTitle title={`${payout.receipt_no ?? "Payout"}: ${money(payout.amount_cents)}`}>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span>
            Paid to{" "}
            <Link href={`/admin/crm/people/${person.id}`} className="font-medium text-foreground underline-offset-4 hover:underline">
              {person.name}
            </Link>{" "}
            on {formatDay(payout.paid_on)}
            {payout.method ? `, through ${payout.method}` : ""}.
          </span>
          {payout.note && <span>Your note: {payout.note}</span>}
        </span>
      </PageTitle>
      <PayoutEditor
        id={payout.id}
        personId={person.id}
        payout={payout}
        payee={fill.payee}
        myName={details.name}
        notes={fill.notes}
        look={look}
        details={details}
        url={payoutUrl(payout)}
        mail={fill.mail}
        canSend={canSend}
      />
    </>
  );
}
