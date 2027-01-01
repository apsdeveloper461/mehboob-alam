import { z } from "zod";

/**
 * Shapes and small helpers for CRM email, safe to use in the browser too:
 * templates, sequences, settings, fill-ins and sending hours.
 */

const text = (max: number) => z.string().trim().max(max, `Keep this under ${max} characters.`);

export const templateSchema = z.object({
  name: z.string().trim().min(1, "Give it a name.").max(100, "Keep this under 100 characters."),
  subject: z.string().trim().min(1, "Add a subject.").max(200, "Keep this under 200 characters."),
  body: z.string().trim().min(1, "Write the email.").max(10000, "Keep it under 10,000 characters."),
});
export type TemplateInput = z.infer<typeof templateSchema>;
export type Template = TemplateInput & { id: number; updated_at: string };

export const stepSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("email"), day: z.coerce.number().int().min(0).max(120), template_id: z.coerce.number().int().positive("Pick a template.") }),
  z.object({ kind: z.literal("task"), day: z.coerce.number().int().min(0).max(120), task: z.string().trim().min(1, "Say what to do.").max(300) }),
]);
export type Step = z.infer<typeof stepSchema>;

export const sequenceSchema = z.object({
  name: z.string().trim().min(1, "Give it a name.").max(100, "Keep this under 100 characters."),
  steps: z
    .array(stepSchema)
    .min(1, "Add at least one step.")
    .max(12, "Twelve steps at most.")
    .refine((steps) => steps.every((s, i) => i === 0 || s.day >= steps[i - 1].day), "Put the steps in day order."),
});
export type SequenceInput = z.infer<typeof sequenceSchema>;
export type Sequence = SequenceInput & { id: number; updated_at: string };

export type Enrollment = {
  id: number;
  lead_id: number;
  sequence_id: number;
  status: "active" | "done" | "stopped";
  step: number;
  started_at: string;
  next_at: string;
  stop_reason: string;
};

export type EmailStatus = "draft" | "queued" | "sending" | "sent" | "delivered" | "bounced" | "complained" | "failed" | "received" | "rejected";
export type EmailOrigin = "manual" | "sequence" | "rule" | "writer" | "reply" | "system";

export type Email = {
  id: number;
  lead_id: number | null;
  direction: "out" | "in";
  status: EmailStatus;
  origin: EmailOrigin;
  to_email: string;
  from_email: string;
  subject: string;
  body: string;
  provider_id: string | null;
  message_id: string;
  in_reply_to: string;
  enrollment_id: number | null;
  /** The template a sequence email was written from, for the Outreach report. */
  template_id: number | null;
  send_at: string | null;
  sent_at: string | null;
  error: string;
  reply_category: string;
  agent_note: string;
  created_at: string;
};

export const STATUS_LABEL: Record<EmailStatus, string> = {
  draft: "Waiting for approval",
  queued: "Waiting to send",
  sending: "Sending",
  sent: "Sent",
  delivered: "Delivered",
  bounced: "Bounced",
  complained: "Marked as spam",
  failed: "Not sent",
  received: "Received",
  rejected: "Rejected",
};

export const settingsSchema = z
  .object({
    dailyCap: z.coerce.number().int().min(1, "At least 1.").max(100, "Resend's free plan stops at 100 a day."),
    startHour: z.coerce.number().int("Use a whole number.").min(0, "The start hour can't be below 0.").max(23, "The start hour can't be above 23."),
    endHour: z.coerce.number().int("Use a whole number.").min(1, "The end hour can't be below 1.").max(24, "The end hour can't be above 24."),
    weekdaysOnly: z.boolean(),
    defaultTimeZone: z.string().trim().refine(validZone, "Use a time zone such as Europe/London."),
    senderName: text(100).min(1, "Add your name."),
    postalAddress: text(200),
    noReplyDays: z.coerce.number().int("Use a whole number.").min(0, "This can't be below 0.").max(60, "This can't be above 60."),
    lostRevisitDays: z.coerce.number().int("Use a whole number.").min(0, "This can't be below 0.").max(730, "This can't be above 730."),
    welcomeTemplateId: z.coerce.number().int().positive().nullable(),
    paymentCheckDays: z.coerce.number().int("Use a whole number.").min(0, "This can't be below 0.").max(60, "This can't be above 60."),
    sequenceApproval: z.boolean(),
  })
  .refine((s) => s.endHour > s.startHour, { message: "End after the start.", path: ["endHour"] });
export type CrmSettings = z.infer<typeof settingsSchema>;

export const DEFAULT_SETTINGS: CrmSettings = {
  dailyCap: 20,
  startHour: 9,
  endHour: 17,
  weekdaysOnly: true,
  defaultTimeZone: "Europe/London",
  senderName: "Mehboob Alam",
  postalAddress: "",
  noReplyDays: 5,
  lostRevisitDays: 90,
  welcomeTemplateId: null,
  paymentCheckDays: 3,
  sequenceApproval: false,
};

/* --------------------------------------------------------------- Fill-ins */

export const FILL_INS = [
  ["first_name", "First name"],
  ["name", "Full name"],
  ["business", "Business"],
  ["opener", "Personal opening line"],
  ["my_name", "Your name"],
  ["prices_link", "Their personal link to the prices"],
  ["work_link", "Their personal link to your work"],
] as const;

export type FillValues = Partial<Record<(typeof FILL_INS)[number][0] | string, string>>;

/** Made-up lead details for previews and test emails. */
export const SAMPLE_VALUES: FillValues = {
  first_name: "Sarah",
  name: "Sarah Khan",
  business: "Bright Smile Clinic",
  opener: "I saw your clinic's new booking page last week and liked how simple it was.",
  my_name: "Mehboob",
  prices_link: "https://mehboobalam.vercel.app/hire",
  work_link: "https://mehboobalam.vercel.app/work",
};

const FILL = /\{\{\s*([a-z_]+)\s*\}\}/g;

/** Fill-ins used in a text that have no value for this lead. */
export function missingFillIns(source: string, values: FillValues) {
  return [...new Set([...source.matchAll(FILL)].map((m) => m[1]))].filter((key) => !values[key]?.trim());
}

/**
 * Puts the lead's details into a template. A line that holds only an empty
 * fill-in (an opener not written yet) is dropped instead of left blank.
 */
export function fillIn(source: string, values: FillValues) {
  return source
    .split("\n")
    .filter((line) => {
      const keys = [...line.matchAll(FILL)].map((m) => m[1]);
      return !(keys.length && line.replace(FILL, "").trim() === "" && keys.every((k) => !values[k]?.trim()));
    })
    .join("\n")
    .replace(FILL, (_, key: string) => values[key]?.trim() ?? "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? "";

/* ------------------------------------------------------- Sending hours */

export function validZone(zone: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    return zone.length > 0;
  } catch {
    return false;
  }
}

const COUNTRY_ZONES: [RegExp, string][] = [
  [/^(uk|u\.k\.|united kingdom|england|scotland|wales|great britain|britain|gb)$/i, "Europe/London"],
  [/^(ireland)$/i, "Europe/Dublin"],
  [/^(us|usa|u\.s\.|united states|america)$/i, "America/New_York"],
  [/^(canada)$/i, "America/Toronto"],
  [/^(australia)$/i, "Australia/Sydney"],
  [/^(new zealand|nz)$/i, "Pacific/Auckland"],
  [/^(uae|united arab emirates|dubai)$/i, "Asia/Dubai"],
  [/^(saudi arabia|ksa)$/i, "Asia/Riyadh"],
  [/^(qatar)$/i, "Asia/Qatar"],
  [/^(pakistan)$/i, "Asia/Karachi"],
  [/^(india)$/i, "Asia/Kolkata"],
  [/^(germany)$/i, "Europe/Berlin"],
  [/^(france)$/i, "Europe/Paris"],
  [/^(netherlands|holland)$/i, "Europe/Amsterdam"],
  [/^(spain)$/i, "Europe/Madrid"],
  [/^(italy)$/i, "Europe/Rome"],
  [/^(singapore)$/i, "Asia/Singapore"],
];

/** The lead's own zone, a guess from their country, or the default. */
export function zoneFor(lead: { time_zone?: string; country?: string }, fallback: string) {
  if (lead.time_zone && validZone(lead.time_zone)) return lead.time_zone;
  const country = (lead.country ?? "").trim();
  return COUNTRY_ZONES.find(([re]) => re.test(country))?.[1] ?? fallback;
}

export const isUk = (country: string) => COUNTRY_ZONES[0][0].test(country.trim());

function parts(at: Date, zone: string) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", weekday: "short", hourCycle: "h23" })
      .formatToParts(at)
      .map((x) => [x.type, x.value]),
  );
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour, min: +p.minute, weekday: p.weekday as string };
}

/** The moment a wall-clock time happens in a zone. */
function wallTime(y: number, m: number, d: number, hour: number, zone: string) {
  const guess = Date.UTC(y, m - 1, d, hour);
  const p = parts(new Date(guess), zone);
  const offset = Date.UTC(p.y, p.m - 1, p.d, p.h, p.min) - guess;
  return new Date(guess - offset);
}

/** Now, if it's inside sending hours in that zone; otherwise when the next window opens. */
export function nextSendingTime(now: Date, zone: string, s: Pick<CrmSettings, "startHour" | "endHour" | "weekdaysOnly">): Date {
  const today = parts(now, zone);
  for (let i = 0; i < 10; i++) {
    const day = new Date(Date.UTC(today.y, today.m - 1, today.d + i));
    const [y, m, d] = [day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate()];
    const weekday = day.getUTCDay();
    if (s.weekdaysOnly && (weekday === 0 || weekday === 6)) continue;
    const start = wallTime(y, m, d, s.startHour, zone);
    const end = wallTime(y, m, d, s.endHour, zone);
    if (now < start) return start;
    if (now < end) return now;
  }
  return now;
}

export const localTime = (at: Date, zone: string) => at.toLocaleString("en-GB", { timeZone: zone, weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false });
