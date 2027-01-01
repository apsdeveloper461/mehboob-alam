import { notFound } from "next/navigation";
import { SalesLeadView } from "@/components/portal/team-views";
import { personAs, requirePortal } from "@/lib/portal/auth";
import { salesLead } from "@/lib/portal/team";

export const metadata = { title: "Lead" };

/** One of the salesperson's own leads. Any other id is "not found", never someone else's lead. */
export default async function SalesLeadPage({ params }: { params: Promise<{ id: string }> }) {
  const person = personAs(await requirePortal("salesperson"), "salesperson")!;
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id < 1) notFound();
  const found = await salesLead(person, id);
  if (!found) notFound();
  return <SalesLeadView lead={found.lead} activities={found.activities} />;
}
