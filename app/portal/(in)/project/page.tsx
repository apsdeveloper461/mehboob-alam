import { ClientView } from "@/components/portal/views";
import { todayHere } from "@/lib/crm/schema";
import { requirePortal } from "@/lib/portal/auth";
import { clientProject } from "@/lib/portal/data";

export const metadata = { title: "Your project" };

export default async function ClientPage() {
  const user = await requirePortal("client");
  const projects = (await Promise.all(user.clients.map(clientProject))).filter((p) => p !== null);
  return <ClientView projects={projects} today={todayHere()} />;
}
