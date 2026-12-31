import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { crmConnected, leadFromBooking } from "@/lib/crm/db";
import { notifyBooking } from "@/lib/notify";

/**
 * Cal.com calls this when a call is booked, moved or cancelled, and the CRM
 * follows along. Each call is signed with CAL_WEBHOOK_SECRET (set with
 * `npm run admin:crm`); anything without a matching signature is refused.
 */

const EVENTS = ["BOOKING_CREATED", "BOOKING_RESCHEDULED", "BOOKING_CANCELLED"] as const;

const answer = z.looseObject({ value: z.unknown().optional() });
const bookingSchema = z.object({
  triggerEvent: z.string(),
  payload: z
    .looseObject({
      uid: z.string().max(200).optional(),
      rescheduleUid: z.string().max(200).nullish(),
      fromReschedule: z.string().max(200).nullish(),
      startTime: z.string().max(60).optional(),
      additionalNotes: z.string().max(5000).nullish(),
      attendees: z.array(z.looseObject({ name: z.string().max(200).optional(), email: z.string().max(200).optional(), timeZone: z.string().max(80).optional() })).optional(),
      responses: z.record(z.string(), answer).optional(),
    })
    .optional(),
});

function signedBy(secret: string, body: string, signature: string) {
  if (!/^[0-9a-f]{64}$/i.test(signature)) return false;
  const expected = createHmac("sha256", secret).update(body).digest();
  return timingSafeEqual(expected, Buffer.from(signature, "hex"));
}

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

export async function POST(request: Request) {
  const secret = process.env.CAL_WEBHOOK_SECRET ?? "";
  if (!secret || !crmConnected()) return new Response("Not set up", { status: 503 });

  const body = await request.text();
  if (body.length > 200_000) return new Response("Too large", { status: 413 });
  if (!signedBy(secret, body, request.headers.get("x-cal-signature-256") ?? "")) return new Response("Bad signature", { status: 401 });

  let parsed;
  try {
    parsed = bookingSchema.safeParse(JSON.parse(body));
  } catch {
    return new Response("Not JSON", { status: 400 });
  }
  if (!parsed.success) return new Response("Unexpected payload", { status: 400 });

  const { triggerEvent, payload } = parsed.data;
  // Cal.com's test button and events the CRM doesn't use get a plain OK.
  if (!payload || !EVENTS.includes(triggerEvent as (typeof EVENTS)[number])) return Response.json({ ok: true, ignored: triggerEvent });

  const guest = payload.attendees?.[0] ?? {};
  const email = text(guest.email) || text(payload.responses?.email?.value);
  const name = text(guest.name) || text(payload.responses?.name?.value);
  if (!email && !payload.uid) return new Response("No guest", { status: 400 });

  const notes = [text(payload.responses?.notes?.value) || text(payload.additionalNotes)].filter(Boolean).join("\n\n");

  const booking = {
    event: triggerEvent as (typeof EVENTS)[number],
    uid: payload.uid ?? "",
    previousUid: payload.rescheduleUid ?? payload.fromReschedule ?? "",
    name: name.slice(0, 200),
    email: z.email().safeParse(email).success ? email : "",
    startTime: payload.startTime && !Number.isNaN(Date.parse(payload.startTime)) ? new Date(payload.startTime).toISOString() : "",
    notes: notes.slice(0, 5000),
  };
  try {
    const leadId = await leadFromBooking(booking);
    // The greeting never fails the hook; the same booking is never emailed twice, even when Cal.com retries.
    await notifyBooking({ ...booking, timeZone: text(guest.timeZone) });
    return Response.json({ ok: true, lead: leadId });
  } catch (error) {
    console.error("Cal.com booking didn't reach the CRM", error);
    // A 500 makes Cal.com try again later.
    return new Response("Failed", { status: 500 });
  }
}
