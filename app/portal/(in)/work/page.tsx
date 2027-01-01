import { WorkView } from "@/components/portal/team-views";
import { todayHere } from "@/lib/crm/schema";
import { personAs, requirePortal } from "@/lib/portal/auth";
import { workDashboard } from "@/lib/portal/team";

export const metadata = { title: "Work" };

export default async function WorkPage() {
  const person = personAs(await requirePortal("developer"), "developer")!;
  return <WorkView name={person.name} data={await workDashboard(person)} today={todayHere()} />;
}
