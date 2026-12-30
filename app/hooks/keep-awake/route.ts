import { ping } from "@/lib/crm/db";
import { supabaseConnected } from "@/lib/supabase";

/**
 * Supabase pauses a free project after about a week with no use, and a paused project
 * would take the whole site down now that its content lives there. One small read counts
 * as use. A GitHub Action calls this every 6 hours (.github/workflows/keep-awake.yml) and
 * Vercel once a day (vercel.json), so one can fail without the project going to sleep.
 * It reads one row and says nothing about it, so it is safe to leave open.
 */
export async function GET() {
  if (!supabaseConnected()) return Response.json({ ok: false, reason: "Supabase not connected" }, { status: 503 });
  try {
    await ping();
    return Response.json({ ok: true, at: new Date().toISOString() }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Keep-awake read failed", error);
    return Response.json({ ok: false }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
