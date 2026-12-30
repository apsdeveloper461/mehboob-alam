import { timingSafeEqual } from "node:crypto";
import { crmConnected } from "@/lib/crm/db";
import { runAutomation } from "@/lib/crm/automation";

/**
 * The CRM's hourly pass: sends what is due, moves sequences on and applies the
 * rules. Called by GitHub Actions (.github/workflows/crm-automation.yml) with
 * "Authorization: Bearer <CRON_SECRET>"; Vercel's own cron sends the same header.
 */

export const maxDuration = 60;

function allowed(request: Request) {
  const secret = process.env.CRON_SECRET ?? "";
  const given = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  return secret.length >= 16 && given.length === expected.length && timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}

export async function GET(request: Request) {
  if (!allowed(request)) return new Response("Not allowed", { status: 401 });
  if (!crmConnected()) return new Response("Not set up", { status: 503 });
  const report = await runAutomation();
  if (report.errors.length) console.error("CRM automation problems", report.errors);
  return Response.json({ ok: true, ...report }, { headers: { "Cache-Control": "no-store" } });
}
