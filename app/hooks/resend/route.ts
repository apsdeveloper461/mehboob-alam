import { z } from "zod";
import { crmConnected } from "@/lib/crm/db";
import { emailEvent, receiveEmail } from "@/lib/crm/automation";
import { verifyWebhook, webhookReady } from "@/lib/crm/mail";

/**
 * Resend calls this when mail arrives for the outreach address, and with delivery
 * news (delivered, bounced, marked as spam) for mail the CRM sent. Every call is
 * signed with RESEND_WEBHOOK_SECRET; anything else is refused.
 */

const eventSchema = z.object({
  type: z.string().max(60),
  data: z.looseObject({
    email_id: z.string().max(200),
    bounce: z.looseObject({ type: z.string().max(60).optional(), message: z.string().max(2000).optional() }).optional(),
  }),
});

export async function POST(request: Request) {
  if (!webhookReady() || !crmConnected()) return new Response("Not set up", { status: 503 });
  const body = await request.text();
  if (body.length > 500_000) return new Response("Too large", { status: 413 });
  if (!verifyWebhook(body, request.headers)) return new Response("Bad signature", { status: 401 });

  let parsed;
  try {
    parsed = eventSchema.safeParse(JSON.parse(body));
  } catch {
    return new Response("Not JSON", { status: 400 });
  }
  if (!parsed.success) return Response.json({ ok: true, ignored: true });

  const { type, data } = parsed.data;
  try {
    if (type === "email.received") {
      const lead = await receiveEmail(data.email_id);
      return Response.json({ ok: true, lead });
    }
    await emailEvent(type, data.email_id, data.bounce);
    return Response.json({ ok: true });
  } catch (error) {
    console.error("Resend event failed", type, error);
    // A 500 makes Resend try again later.
    return new Response("Failed", { status: 500 });
  }
}
