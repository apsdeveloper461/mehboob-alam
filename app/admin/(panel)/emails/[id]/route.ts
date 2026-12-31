import { requireAdmin } from "@/lib/auth";
import { crmConnected } from "@/lib/crm/db";
import { getLook } from "@/lib/crm/email";
import { DEFAULT_LOOK } from "@/lib/email-look";
import { sampleEmails } from "@/lib/emails";

/** One email preview as its own HTML page, the way a mail app would show it. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const found = sampleEmails(crmConnected() ? await getLook().catch(() => DEFAULT_LOOK) : DEFAULT_LOOK).find((e) => e.id === id);
  if (!found) return new Response("No such email.", { status: 404 });
  return new Response(found.email.html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}
