import { timingSafeEqual } from "node:crypto";
import { crmConnected, ping } from "@/lib/crm/db";

/**
 * Vercel runs this once a day (see vercel.json). Supabase pauses a free project
 * after about a week with no use, and one small read is enough to count as use.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET ?? "";
  const sent = Buffer.from(request.headers.get("authorization") ?? "");
  const wanted = Buffer.from(`Bearer ${secret}`);
  if (!secret || sent.length !== wanted.length || !timingSafeEqual(sent, wanted)) return new Response("Not allowed", { status: 401 });
  if (!crmConnected()) return Response.json({ ok: false, reason: "CRM not connected" });
  await ping();
  return Response.json({ ok: true });
}
