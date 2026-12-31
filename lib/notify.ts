import "server-only";
import { getContent } from "@/lib/content";
import { crmConnected } from "@/lib/crm/db";
import { getLook } from "@/lib/crm/email";
import { mailReady, sendMail } from "@/lib/crm/mail";
import { DEFAULT_LOOK, type Look } from "@/lib/email-look";
import { bookingGuest, bookingOwner, formOwner, formThanks, unfinishedOwner, type BookingNews, type Email, type FormMessage, type UnfinishedForm } from "@/lib/emails";

/**
 * Sends the emails the site writes by itself (their wording lives in lib/emails.ts, previewed at
 * /admin/emails). They go through Resend (RESEND_API_KEY and MAIL_FROM). Until that is set up
 * nothing is sent and nothing fails: forms and bookings work exactly the same.
 */

export type { BookingNews, FormMessage, UnfinishedForm };

/** Sends without ever throwing: a failed email is logged and the caller carries on. */
async function trySend(to: string, email: Email, key: string, extra: { replyTo?: string; kind: string }): Promise<boolean> {
  try {
    await sendMail({ to, subject: email.subject, text: email.text, html: email.html, ...(extra.replyTo ? { replyTo: extra.replyTo } : {}), tags: { kind: extra.kind } }, key);
    return true;
  } catch (error) {
    console.error(`Email "${email.subject}" wasn't sent`, error);
    return false;
  }
}

const ownerEmail = async () => (await getContent()).profile.email;

/** The saved look, or the brand kit when the CRM isn't connected or can't be reached. */
async function look(): Promise<Look> {
  if (!crmConnected()) return DEFAULT_LOOK;
  try {
    return await getLook();
  } catch {
    return DEFAULT_LOOK;
  }
}

/**
 * After the contact form: a thank-you with the booking link to the visitor, and the message to
 * the owner. Returns whether the visitor's email went out, so the browser knows not to send its own.
 */
export async function notifyFormSent(m: FormMessage): Promise<boolean> {
  if (!mailReady()) return false;
  const [owner, style] = await Promise.all([ownerEmail(), look()]);
  const [visitor] = await Promise.all([
    trySend(m.email, formThanks(m, style), `form-thanks-${m.id}`, { kind: "form-thanks" }),
    owner ? trySend(owner, formOwner(m, style), `form-owner-${m.id}`, { replyTo: m.email, kind: "form-owner" }) : Promise.resolve(false),
  ]);
  return visitor;
}

/** A greeting to whoever booked, moved or cancelled a call, and a note to the owner. */
export async function notifyBooking(b: BookingNews): Promise<void> {
  if (!mailReady()) return;
  const key = `${b.event}-${b.uid || b.email}-${b.startTime}`;
  const [owner, style] = await Promise.all([ownerEmail(), look()]);
  await Promise.all([
    b.email ? trySend(b.email, bookingGuest(b, style), `guest-${key}`, { kind: "booking-guest" }) : Promise.resolve(false),
    owner ? trySend(owner, bookingOwner(b, style), `owner-${key}`, { ...(b.email ? { replyTo: b.email } : {}), kind: "booking-owner" }) : Promise.resolve(false),
  ]);
}

/** One heads-up to the owner about a form someone started and left. Never to the visitor: they didn't send it. */
export async function notifyUnfinished(u: UnfinishedForm, leadId: number): Promise<void> {
  if (!mailReady()) return;
  const [owner, style] = await Promise.all([ownerEmail(), look()]);
  if (owner) await trySend(owner, unfinishedOwner(u, style), `unfinished-${leadId}`, { ...(u.email ? { replyTo: u.email } : {}), kind: "unfinished-owner" });
}
