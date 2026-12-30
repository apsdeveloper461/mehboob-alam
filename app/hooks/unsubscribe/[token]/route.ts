import { crmConnected } from "@/lib/crm/db";
import { unsubscribe } from "@/lib/crm/email";

/**
 * One-click unsubscribe (RFC 8058): Gmail and others POST here from their own
 * "Unsubscribe" button. A plain visit goes to the page with the button instead,
 * so link scanners opening the URL never unsubscribe anyone.
 */

export async function POST(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  if (!crmConnected()) return new Response("Not set up", { status: 503 });
  const done = await unsubscribe((await params).token);
  return new Response(done ? "Unsubscribed" : "Unknown link", { status: done ? 200 : 404 });
}

export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  return Response.redirect(new URL(`/unsubscribe/${encodeURIComponent((await params).token)}`, request.url), 303);
}
