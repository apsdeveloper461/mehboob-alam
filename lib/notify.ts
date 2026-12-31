import "server-only";
import { getContent } from "@/lib/content";
import { mailReady, sendMail } from "@/lib/crm/mail";
import { BOOKING_URL, CALL_MINUTES } from "@/lib/offer";
import { SITE_URL } from "@/lib/site";

/**
 * The emails the site sends by itself: a thank-you to whoever writes through the contact form,
 * a greeting when someone books a call, and a heads-up to the owner for both. They go through
 * Resend (RESEND_API_KEY and MAIL_FROM). Until that is set up nothing is sent and nothing fails:
 * the form and the bookings work exactly the same.
 */

const OWNER_ZONE = "Asia/Karachi";
const first = (name: string) => name.trim().split(/\s+/)[0] || "there";
const quote = (text: string) =>
  text
    .split(/\r?\n/)
    .map((line) => `> ${line}`)
    .join("\n");

const SIGNATURE = ["Mehboob Alam", "Full-stack AI engineer", SITE_URL].join("\n");

/** Sends without ever throwing: a failed email is logged and the caller carries on. */
async function trySend(mail: Parameters<typeof sendMail>[0], key: string): Promise<boolean> {
  try {
    await sendMail(mail, key);
    return true;
  } catch (error) {
    console.error(`Email "${mail.subject}" wasn't sent`, error);
    return false;
  }
}

const ownerEmail = async () => (await getContent()).profile.email;

export type FormMessage = { id: string; name: string; email: string; service: string; message: string };

/**
 * After the contact form: a thank-you with the booking link to the visitor, and the message to
 * the owner. Returns whether the visitor's email went out, so the browser knows not to send its own.
 */
export async function notifyFormSent(m: FormMessage): Promise<boolean> {
  if (!mailReady()) return false;
  const name = first(m.name);
  const about = m.service && !/not sure|something else/i.test(m.service) ? m.service : "your project";

  const toVisitor = trySend(
    {
      to: m.email,
      subject: `${name}, your message just landed. Let's talk it through?`,
      text: [
        `Hi ${name},`,
        `Thanks for writing about ${about}. Your message is with me, and I'll reply personally within one working day.`,
        `Want to move faster? Pick a time for a free ${CALL_MINUTES}-minute call and we'll go through it together:\n${BOOKING_URL}`,
        "On the call I'll tell you what I would build, how long it takes and what it costs. No slides, no pressure.",
        SIGNATURE,
        `What you sent:\n${quote(m.message)}`,
      ].join("\n\n"),
      tags: { kind: "form-thanks" },
    },
    `form-thanks-${m.id}`,
  );

  const owner = await ownerEmail();
  const toOwner = owner
    ? trySend(
        {
          to: owner,
          replyTo: m.email,
          subject: `New lead: ${m.name}${m.service ? ` wants ${m.service}` : " wrote to you"}`,
          text: [
            `${m.name} <${m.email}> sent a message from the website.`,
            m.service ? `About: ${m.service}` : "",
            quote(m.message),
            `Reply to this email to answer them directly, or open the lead: ${SITE_URL}/admin/crm/leads`,
          ]
            .filter(Boolean)
            .join("\n\n"),
          tags: { kind: "form-owner" },
        },
        `form-owner-${m.id}`,
      )
    : Promise.resolve(false);

  const [visitor] = await Promise.all([toVisitor, toOwner]);
  return visitor;
}

export type BookingNews = {
  event: "BOOKING_CREATED" | "BOOKING_RESCHEDULED" | "BOOKING_CANCELLED";
  uid: string;
  name: string;
  email: string;
  startTime: string;
  /** The guest's own time zone, when Cal.com sends it. */
  timeZone: string;
  notes: string;
};

/** A date in the given zone, falling back to UTC when Cal.com sends a zone this server doesn't know. */
function format(iso: string, timeZone: string, options: Intl.DateTimeFormatOptions) {
  try {
    return new Date(iso).toLocaleString("en-GB", { ...options, timeZone });
  } catch {
    return new Date(iso).toLocaleString("en-GB", { ...options, timeZone: "UTC" });
  }
}
/** "Monday 4 January at 10:00 GMT-5", for the email itself. */
const when = (iso: string, timeZone: string) => format(iso, timeZone, { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit", timeZoneName: "short" });
/** "Monday", short enough for a subject line. */
const weekday = (iso: string, timeZone: string) => format(iso, timeZone, { weekday: "long" });

/** A greeting to whoever booked, moved or cancelled a call, and a note to the owner. Cal.com still sends the invite with the Meet link. */
export async function notifyBooking(b: BookingNews): Promise<void> {
  if (!mailReady()) return;
  const name = first(b.name);
  const theirs = b.startTime ? when(b.startTime, b.timeZone || "UTC") : "";
  const ours = b.startTime ? when(b.startTime, OWNER_ZONE) : "";
  const day = b.startTime ? weekday(b.startTime, b.timeZone || "UTC") : "";
  const key = `${b.event}-${b.uid || b.email}-${b.startTime}`;

  const guest = {
    BOOKING_CREATED: {
      subject: `${name}, you're booked! See you ${day || "soon"}`,
      body: [
        `Hi ${name},`,
        `Great to have you on the calendar${theirs ? ` for ${theirs}` : ""}. The invite with the Google Meet link is in a separate email from Cal.com.`,
        `To make the ${CALL_MINUTES} minutes count, it helps to have:\n- a line or two on what you want to build or fix\n- a link to your current website or app, if there is one\n- any date you need it by`,
        "Nothing to prepare beyond that. Just bring the idea and I'll bring the questions.",
        `Need a different time? Use the link in the Cal.com invite, or book again here: ${BOOKING_URL}`,
      ],
    },
    BOOKING_RESCHEDULED: {
      subject: `New time locked in, ${name}${day ? `: see you ${day}` : ""}`,
      body: [`Hi ${name},`, `All set: our call is now${theirs ? ` on ${theirs}` : " at the new time"}. Cal.com has sent the updated invite with the Meet link.`, "Talk soon."],
    },
    BOOKING_CANCELLED: {
      subject: `Sorry we missed each other, ${name}`,
      body: [`Hi ${name},`, "No problem at all, the call is cancelled. Whenever the timing suits you better, grab another slot here:", BOOKING_URL, "Or just reply to this email with your question."],
    },
  }[b.event];

  const sends: Promise<boolean>[] = [];
  if (b.email) sends.push(trySend({ to: b.email, subject: guest.subject, text: [...guest.body, SIGNATURE].join("\n\n"), tags: { kind: "booking-guest" } }, `guest-${key}`));

  const owner = await ownerEmail();
  if (owner) {
    const what = { BOOKING_CREATED: "Call booked", BOOKING_RESCHEDULED: "Call moved", BOOKING_CANCELLED: "Call cancelled" }[b.event];
    sends.push(
      trySend(
        {
          to: owner,
          ...(b.email ? { replyTo: b.email } : {}),
          subject: `${what}: ${b.name || b.email}${ours ? `, ${ours}` : ""}`,
          text: [`${b.name || "Someone"} <${b.email || "no email"}>`, ours ? `When: ${ours}` : "", b.notes ? `Their notes:\n${quote(b.notes)}` : "", `${SITE_URL}/admin/crm`].filter(Boolean).join("\n\n"),
          tags: { kind: "booking-owner" },
        },
        `owner-${key}`,
      ),
    );
  }
  await Promise.all(sends);
}
