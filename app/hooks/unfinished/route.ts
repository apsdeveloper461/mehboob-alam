import { crmConnected, leadFromUnfinished } from "@/lib/crm/db";
import { notifyUnfinished } from "@/lib/notify";
import { countAttempt, minutesBlocked } from "@/lib/rate-limit";
import { unfinishedSchema } from "@/lib/schemas/public";

/**
 * The browser posts here when a visitor typed an email or phone into a form and then left the
 * page without sending it. The answer is always an empty 204, so a bot learns nothing.
 */
export async function POST(request: Request) {
  const nothing = new Response(null, { status: 204 });
  // Only this site's own pages post here.
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== new URL(request.url).host) return nothing;

  const raw = await request.text();
  if (raw.length > 12_000) return nothing;
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return nothing;
  }
  const parsed = unfinishedSchema.safeParse(json);
  if (!parsed.success || parsed.data.website || !crmConnected()) return nothing;

  try {
    if ((await minutesBlocked("unfinished", 5)) > 0) return nothing;
    await countAttempt("unfinished", 60);
    const { website: _bot, ...u } = parsed.data;
    const id = await leadFromUnfinished(u);
    const filled = [u.business && `Business: ${u.business}`, u.url && `Website: ${u.url}`, u.service && `About: ${u.service}`, u.message].filter(Boolean).join("\n\n");
    if (id) await notifyUnfinished({ ...u, filled }, id);
  } catch (error) {
    console.error("Saving an unfinished form failed", error);
  }
  return nothing;
}
