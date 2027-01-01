import { crmConnected } from "@/lib/crm/db";
import { partnerAddLead } from "@/lib/portal/data";
import { partnerByKey } from "@/lib/portal/push";
import { leadFields } from "@/lib/portal/view";
import { countAttempt, minutesBlocked } from "@/lib/rate-limit";
import { partnerLeadSchema } from "@/lib/schemas/portal";

/**
 * A partner's private lead address. Their CRM, Zapier or Make posts one lead
 * at a time, as JSON or a form. A lead you already have is not added again;
 * the first to bring a lead keeps the credit.
 */

const reply = (status: number, body: Record<string, unknown>) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request, { params }: { params: Promise<{ key: string }> }) {
  if ((await minutesBlocked("partner-hook", 120)) > 0) return reply(429, { ok: false, error: "Too many leads at once. Wait a few minutes and send the rest." });
  await countAttempt("partner-hook", 60);
  if (!crmConnected()) return reply(503, { ok: false, error: "Not taking leads right now. Try again later." });

  let partner: Awaited<ReturnType<typeof partnerByKey>>;
  try {
    partner = await partnerByKey((await params).key);
  } catch (error) {
    console.error("Checking a partner lead address failed", error);
    return reply(503, { ok: false, error: "Not taking leads right now. Try again later." });
  }
  if (!partner) return reply(401, { ok: false, error: "This lead address doesn't work. Ask for a new one." });

  const type = request.headers.get("content-type") ?? "";
  const raw = await request.text();
  if (raw.length > 20_000) return reply(413, { ok: false, error: "Send one lead at a time." });
  let body: Record<string, unknown>;
  try {
    body = type.includes("application/json") || /^\s*\{/.test(raw) ? JSON.parse(raw) : Object.fromEntries(new URLSearchParams(raw));
  } catch {
    return reply(400, { ok: false, error: "Send the lead as JSON or a form." });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) return reply(400, { ok: false, error: "Send one lead as a JSON object." });

  const parsed = partnerLeadSchema.safeParse(leadFields(body));
  if (!parsed.success) {
    const errors = Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0] ?? "lead"), i.message]));
    return reply(400, { ok: false, error: "Some details are missing or don't look right.", errors });
  }

  try {
    const status = await partnerAddLead(partner, parsed.data, "their CRM");
    return reply(200, { ok: true, status, message: status === "added" ? "Thanks, the lead is in." : "Already known to us, so it wasn't added again." });
  } catch (error) {
    console.error("A partner lead didn't save", error);
    return reply(500, { ok: false, error: "That didn't save. Send it again in a minute." });
  }
}

export function GET() {
  return reply(405, { ok: false, error: "Send leads here with POST." });
}
