import { SalesView } from "@/components/portal/team-views";
import { todayHere } from "@/lib/crm/schema";
import { personAs, requirePortal } from "@/lib/portal/auth";
import { salesDashboard } from "@/lib/portal/team";

export const metadata = { title: "Sales" };

export default async function SalesPage() {
  const person = personAs(await requirePortal("salesperson"), "salesperson")!;
  return <SalesView name={person.name} data={await salesDashboard(person)} today={todayHere()} />;
}
