import { PartnerView } from "@/components/portal/views";
import { personAs, requirePortal } from "@/lib/portal/auth";
import { partnerDashboard } from "@/lib/portal/data";

export const metadata = { title: "Partner" };

export default async function PartnerPage() {
  const user = await requirePortal("partner");
  const partner = personAs(user, "partner")!;
  return <PartnerView name={partner.name} data={await partnerDashboard(partner)} />;
}
