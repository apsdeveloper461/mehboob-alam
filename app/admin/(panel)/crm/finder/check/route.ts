import { isAdmin } from "@/lib/auth";
import { checkFoundSite } from "@/lib/crm/finder";
import { publicUrl } from "@/lib/crm/site-check";

export const maxDuration = 60;

/**
 * Reads one business's website for the lead finder. A route rather than a
 * server action because the browser sends server actions one at a time, and
 * the finder reads four websites at once.
 */
export async function POST(request: Request) {
  if (!(await isAdmin())) return Response.json({ ok: false, error: "Sign in again to read websites." }, { status: 401 });
  const from = request.headers.get("sec-fetch-site");
  if (from && from !== "same-origin") return Response.json({ ok: false, error: "Only the finder page can ask for this." }, { status: 403 });
  const body = (await request.json().catch(() => null)) as { website?: unknown } | null;
  try {
    const url = await publicUrl(String(body?.website ?? "").slice(0, 500));
    return Response.json({ ok: true, findings: await checkFoundSite(url.toString()) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return Response.json({ ok: false, error: error instanceof Error ? error.message : "That website couldn't be checked." }, { headers: { "Cache-Control": "private, no-store" } });
  }
}
