import { BOOKING_URL, CALL_MINUTES } from "@/lib/offer";
import { SITE_URL } from "@/lib/site";
import { build as frameBuild, DEFAULT_LOOK, type Email, type Look, type Part } from "@/lib/email-look";

/**
 * Every email the site sends by itself, written once. Each builder returns the subject, a
 * plain-text body and a branded HTML body, so what goes out and what /admin/emails previews
 * can never drift apart. The frame and its look (logo, colours, font) live in lib/email-look.ts and
 * are changed at Settings → Email look. Nothing here sends anything: lib/notify.ts does that.
 */

export type { Email, Look };

const OWNER_ZONE = "Asia/Karachi";

export const firstName = (name: string) => name.trim().split(/\s+/)[0] || "there";

const VISITOR_FOOTER = "You got this because you wrote to me through my website. No mailing list, ever.";
const OWNER_FOOTER = "Sent by your website. Open /admin/crm to see the lead.";

/* ------------------------------------------------------------ Date helpers */

function format(iso: string, timeZone: string, options: Intl.DateTimeFormatOptions) {
  try {
    return new Date(iso).toLocaleString("en-GB", { ...options, timeZone });
  } catch {
    return new Date(iso).toLocaleString("en-GB", { ...options, timeZone: "UTC" });
  }
}
/** "Monday 4 January at 10:00 GMT-5". */
const when = (iso: string, timeZone: string) => format(iso, timeZone, { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit", timeZoneName: "short" });
/** "Monday", short enough for a subject line. */
const weekday = (iso: string, timeZone: string) => format(iso, timeZone, { weekday: "long" });

/* --------------------------------------------------------------- Contact form */

export type FormMessage = { id: string; name: string; email: string; phone?: string; service: string; message: string };

const aboutOf = (service: string) => (service && !/not sure|something else/i.test(service) ? service : "your project");

/** To the visitor, right after the contact form. */
export function formThanks(m: FormMessage, look: Look = DEFAULT_LOOK): Email {
  const build = (subject: string, preheader: string, parts: Part[], footer: string) => frameBuild(look, subject, preheader, parts, footer);
  const name = firstName(m.name);
  return build(
    `${name}, your message just landed. Let's talk it through?`,
    `I'll reply within one working day, or grab a free ${CALL_MINUTES}-minute call now.`,
    [
      { p: `Hi ${name},` },
      { p: `Thanks for writing about ${aboutOf(m.service)}. Your message is with me, and I'll reply personally within one working day.` },
      { p: `Want to move faster? Pick a time for a free ${CALL_MINUTES}-minute call and we'll go through it together.` },
      { button: { label: `Book a free ${CALL_MINUTES}-minute call`, href: BOOKING_URL } },
      { p: "On the call I'll tell you what I would build, how long it takes and what it costs. No slides, no pressure." },
      { small: "What you sent:" },
      { quote: m.message },
    ],
    VISITOR_FOOTER,
  );
}

/** To the owner, right after the contact form. Replying answers the visitor. */
export function formOwner(m: FormMessage, look: Look = DEFAULT_LOOK): Email {
  const build = (subject: string, preheader: string, parts: Part[], footer: string) => frameBuild(look, subject, preheader, parts, footer);
  return build(
    `New lead: ${m.name}${m.service ? ` wants ${m.service}` : " wrote to you"}`,
    `${m.name} sent a message from the website.`,
    [
      { p: `${m.name} sent a message from the website. Hit reply to answer them directly.` },
      { facts: [["Name", m.name], ["Email", m.email], ...(m.phone ? ([["Phone", m.phone]] as [string, string][]) : []), ...(m.service ? ([["About", m.service]] as [string, string][]) : [])] },
      { quote: m.message },
      { button: { label: "Open the lead", href: `${SITE_URL}/admin/crm/leads` } },
    ],
    OWNER_FOOTER,
  );
}

/* ------------------------------------------------------------------- Bookings */

export type BookingEvent = "BOOKING_CREATED" | "BOOKING_RESCHEDULED" | "BOOKING_CANCELLED";
export type BookingNews = {
  event: BookingEvent;
  uid: string;
  name: string;
  email: string;
  startTime: string;
  /** The guest's own time zone, when Cal.com sends it. */
  timeZone: string;
  notes: string;
};

/** To whoever booked, moved or cancelled a call. Cal.com still sends the invite with the Meet link. */
export function bookingGuest(b: BookingNews, look: Look = DEFAULT_LOOK): Email {
  const build = (subject: string, preheader: string, parts: Part[], footer: string) => frameBuild(look, subject, preheader, parts, footer);
  const name = firstName(b.name);
  const zone = b.timeZone || "UTC";
  const theirs = b.startTime ? when(b.startTime, zone) : "";
  const day = b.startTime ? weekday(b.startTime, zone) : "";
  const footer = "You got this because you booked a call on my website.";

  if (b.event === "BOOKING_RESCHEDULED")
    return build(
      `New time locked in, ${name}${day ? `: see you ${day}` : ""}`,
      "Our call has a new time. The updated invite is in your inbox.",
      [{ p: `Hi ${name},` }, { p: `All set: our call is now${theirs ? ` on ${theirs}` : " at the new time"}. Cal.com has sent the updated invite with the Google Meet link.` }, { p: "Talk soon." }],
      footer,
    );
  if (b.event === "BOOKING_CANCELLED")
    return build(
      `Sorry we missed each other, ${name}`,
      "No problem. Grab another time whenever it suits you.",
      [
        { p: `Hi ${name},` },
        { p: "No problem at all, the call is cancelled. Whenever the timing suits you better, grab another slot." },
        { button: { label: "Pick a new time", href: BOOKING_URL } },
        { p: "Or just reply to this email with your question." },
      ],
      footer,
    );
  return build(
    `${name}, you're booked! See you ${day || "soon"}`,
    `Your free ${CALL_MINUTES}-minute call is on the calendar. Here's how to make it count.`,
    [
      { p: `Hi ${name},` },
      { p: `Great to have you on the calendar${theirs ? ` for ${theirs}` : ""}. The invite with the Google Meet link is in a separate email from Cal.com.` },
      { p: `To make the ${CALL_MINUTES} minutes count, it helps to have:` },
      { list: ["a line or two on what you want to build or fix", "a link to your current website or app, if there is one", "any date you need it by"] },
      { p: "Nothing to prepare beyond that. Just bring the idea and I'll bring the questions." },
      { small: "Need a different time? Use the link in the Cal.com invite, or book again:" },
      { button: { label: "Change the time", href: BOOKING_URL } },
    ],
    footer,
  );
}

/** To the owner, for every booking change, in Pakistan time. */
export function bookingOwner(b: BookingNews, look: Look = DEFAULT_LOOK): Email {
  const build = (subject: string, preheader: string, parts: Part[], footer: string) => frameBuild(look, subject, preheader, parts, footer);
  const ours = b.startTime ? when(b.startTime, OWNER_ZONE) : "";
  const what = { BOOKING_CREATED: "Call booked", BOOKING_RESCHEDULED: "Call moved", BOOKING_CANCELLED: "Call cancelled" }[b.event];
  return build(
    `${what}: ${b.name || b.email}${ours ? `, ${ours}` : ""}`,
    `${b.name || "Someone"} ${what.toLowerCase().replace("call ", "")} a call.`,
    [
      { p: `${what}.` },
      { facts: [["Name", b.name || "Someone"], ["Email", b.email || "no email"], ...(ours ? ([["When", ours]] as [string, string][]) : [])] },
      ...(b.notes ? ([{ small: "Their notes:" }, { quote: b.notes }] as Part[]) : []),
      { button: { label: "Open Sales today", href: `${SITE_URL}/admin/crm` } },
    ],
    OWNER_FOOTER,
  );
}

/* ------------------------------------------------------- Unfinished forms */

export type UnfinishedForm = { name: string; email: string; phone: string; form: string; filled: string };

/** To the owner, once, when someone typed their email or phone into a form and left without sending. */
export function unfinishedOwner(u: UnfinishedForm, look: Look = DEFAULT_LOOK): Email {
  const build = (subject: string, preheader: string, parts: Part[], footer: string) => frameBuild(look, subject, preheader, parts, footer);
  const who = u.name || u.email || u.phone;
  return build(
    `${who} started the ${u.form} and left. Follow up?`,
    "Someone left a form half filled. They're in your leads now.",
    [
      { p: `${who} typed their details into the ${u.form} but never pressed send. They're saved as a lead so you can follow up.` },
      { facts: [["Name", u.name || "not given"], ["Email", u.email || "not given"], ["Phone", u.phone || "not given"]] },
      ...(u.filled ? ([{ small: "What they had typed:" }, { quote: u.filled }] as Part[]) : []),
      { button: { label: "See unfinished forms", href: `${SITE_URL}/admin/crm/leads?unfinished=1` } },
    ],
    OWNER_FOOTER,
  );
}

/* ---------------------------------------------------------- Website check */

export type SiteCheckEmail = { name: string; url: string; score: number; problems: { title: string; detail: string }[]; seconds: number; builtWith: string };

/** To the visitor who asked for the free website check on /hire. */
export function siteCheckReport(r: SiteCheckEmail, look: Look = DEFAULT_LOOK): Email {
  const build = (subject: string, preheader: string, parts: Part[], footer: string) => frameBuild(look, subject, preheader, parts, footer);
  const name = firstName(r.name);
  return build(
    `Your website check: ${r.score}/100`,
    r.problems.length ? `${r.problems.length} things that could be better, and how to fix them.` : "Nothing obvious to fix. Nice work.",
    [
      { p: `Hi ${name},` },
      { p: `Here is the check of ${r.url}. It scored ${r.score} out of 100.` },
      ...(r.problems.length ? ([{ p: "What could be better:" }, { list: r.problems.map((p) => `${p.title}: ${p.detail}`) }] as Part[]) : ([{ p: "Nothing obvious to fix. Nice work." }] as Part[])),
      { p: `It loaded in ${r.seconds.toFixed(1)} seconds${r.builtWith ? ` and looks built with ${r.builtWith}` : ""}.` },
      { p: `If you want any of this fixed, reply to this email or book a free ${CALL_MINUTES}-minute call.` },
      { button: { label: "Book the free call", href: `${SITE_URL}/hire#book` } },
    ],
    "You got this because you asked for the check on my website. I won't add you to a mailing list.",
  );
}

/* ------------------------------------------------------------------ Portal */

export type PortalLinkEmail = { name: string; url: string; minutes: number };

/** The link that signs a partner, salesperson, developer or client in to /portal. */
export function portalSignIn(m: PortalLinkEmail, look: Look = DEFAULT_LOOK): Email {
  const build = (subject: string, preheader: string, parts: Part[], footer: string) => frameBuild(look, subject, preheader, parts, footer);
  const life = m.minutes >= 120 ? `${Math.round(m.minutes / 60)} hours` : `${m.minutes} minutes`;
  return build(
    "Your sign-in link",
    `Open it within ${life} to see your dashboard.`,
    [
      { p: `Hi ${firstName(m.name)},` },
      { p: `Here is your link to sign in to your dashboard. It works once, in the next ${life}.` },
      { button: { label: "Sign in", href: m.url } },
      { p: "If you didn't ask for it, you can ignore this email. Nobody can sign in without opening the link." },
    ],
    "You got this because a sign-in link was asked for with this email address.",
  );
}

/* ---------------------------------------------------------------- Previews */

/** Sample data for /admin/emails. */
export function sampleEmails(look: Look = DEFAULT_LOOK): { id: string; to: string; when: string; email: Email }[] {
  const start = new Date(Date.now() + 3 * 86_400_000);
  start.setUTCHours(15, 0, 0, 0);
  const booking: BookingNews = { event: "BOOKING_CREATED", uid: "sample", name: "Sarah Khan", email: "sarah@example.com", startTime: start.toISOString(), timeZone: "Europe/London", notes: "We need a booking page for our clinic." };
  const form: FormMessage = { id: "sample", name: "Sarah Khan", email: "sarah@example.com", phone: "+44 7700 900123", service: "Website + AI", message: "Hi, we run a small clinic and want a new website with online booking and a chat helper.\nCan you do it by March?" };
  return [
    { id: "form-thanks", to: "The visitor", when: "Right after they send the contact form", email: formThanks(form, look) },
    { id: "form-owner", to: "You", when: "Right after someone sends the contact form", email: formOwner(form, look) },
    { id: "booking-created", to: "The guest", when: "When they book a call on Cal.com", email: bookingGuest(booking, look) },
    { id: "booking-rescheduled", to: "The guest", when: "When they move the call", email: bookingGuest({ ...booking, event: "BOOKING_RESCHEDULED" }, look) },
    { id: "booking-cancelled", to: "The guest", when: "When they cancel the call", email: bookingGuest({ ...booking, event: "BOOKING_CANCELLED" }, look) },
    { id: "booking-owner", to: "You", when: "When a call is booked, moved or cancelled", email: bookingOwner(booking, look) },
    { id: "unfinished-owner", to: "You", when: "When someone types their email or phone and leaves without sending", email: unfinishedOwner({ name: "Sarah Khan", email: "sarah@example.com", phone: "", form: "contact form", filled: "About: Website + AI\n\nHi, we run a small clinic and" }, look) },
    { id: "portal-link", to: "A partner, team member or client", when: "When they ask to sign in to their dashboard", email: portalSignIn({ name: "Sarah Khan", url: `${SITE_URL}/portal/sign-in/sample`, minutes: 15 }, look) },
    { id: "site-check", to: "The visitor", when: "After the free website check on /hire", email: siteCheckReport({ name: "Sarah Khan", url: "https://example-clinic.com/", score: 62, seconds: 4.2, builtWith: "WordPress", problems: [{ title: "Slow to load", detail: "The page took over 4 seconds. Most people leave after 3." }, { title: "No online booking", detail: "Visitors have to call to book, so many won't." }] }, look) },
  ];
}
