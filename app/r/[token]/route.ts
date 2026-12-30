import { NextResponse, type NextRequest } from "next/server";
import { recordVisit, safeTarget } from "@/lib/crm/after-sale";
import { crmConnected } from "@/lib/crm/db";

/**
 * A lead's personal link: notes the visit on their history, then opens the
 * page. Only pages on this site can be opened, so the link can't be used to
 * send anyone elsewhere. Mail scanners and link previews are not counted.
 */
const BOTS = /bot|crawl|spider|preview|scan|proofpoint|mimecast|barracuda|safelinks|google-safety|facebookexternalhit|slackbot|whatsapp|curl|wget|python|headless/i;

export async function GET(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const target = safeTarget(request.nextUrl.searchParams.get("to"));
  const agent = request.headers.get("user-agent") ?? "";
  if (crmConnected() && agent && !BOTS.test(agent) && request.headers.get("purpose") !== "prefetch") {
    await recordVisit(token, target).catch((error) => console.error("Recording a link visit failed", error));
  }
  const response = NextResponse.redirect(new URL(target, request.nextUrl.origin), 307);
  response.headers.set("X-Robots-Tag", "noindex");
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}
