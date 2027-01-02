import { z } from "zod";
import { validZone } from "./email-schema";

/** The steps a lead goes through, in order. Won and lost are where a lead ends up. */
export const STAGES = [
  ["new", "New", "Found, not contacted yet"],
  ["contacted", "Contacted", "First message sent"],
  ["replied", "Replied", "They answered"],
  ["call_booked", "Call booked", "Meeting on the calendar"],
  ["proposal_sent", "Proposal sent", "Price and plan sent"],
  ["won", "Won", "They paid"],
  ["lost", "Lost", "They said no"],
] as const;

export type Stage = (typeof STAGES)[number][0];
export const STAGE_KEYS = STAGES.map((s) => s[0]) as [Stage, ...Stage[]];
export const OPEN_STAGES: Stage[] = ["new", "contacted", "replied", "call_booked", "proposal_sent"];
export const stageLabel = (stage: string) => STAGES.find((s) => s[0] === stage)?.[1] ?? stage;

/** The next step on a lead who typed their details into a website form and left without sending. The leads filter "Unfinished forms" looks for it. */
export const UNFINISHED_STEP = "Left a website form without sending. Follow up.";

export const SOURCES = [
  ["linkedin", "LinkedIn"],
  ["fiverr", "Fiverr"],
  ["upwork", "Upwork"],
  ["email", "Cold email"],
  ["finder", "Lead finder"],
  ["website", "Website form"],
  ["calcom", "Cal.com booking"],
  ["referral", "Referral"],
  ["social", "Socials"],
  ["other", "Other"],
] as const;

export type Source = (typeof SOURCES)[number][0];

/** The three ways leads come in. Worked out by the database from the source and who brought them. */
export const STREAMS = [
  ["website", "Website", "Forms, bookings and unfinished forms"],
  ["outreach", "Your outreach", "People you found and contacted"],
  ["partner", "Partners and platforms", "Brought by a partner, Fiverr or Upwork"],
] as const;
export type Stream = (typeof STREAMS)[number][0];
export const streamLabel = (stream: string) => STREAMS.find((s) => s[0] === stream)?.[1] ?? stream;
export const SOURCE_KEYS = SOURCES.map((s) => s[0]) as [Source, ...Source[]];
export const sourceLabel = (source: string) => SOURCES.find((s) => s[0] === source)?.[1] ?? source;

/** Where outreach messages go out, counted with the +1 buttons. */
export const CHANNELS = [
  ["linkedin", "LinkedIn"],
  ["email", "Email"],
  ["fiverr", "Fiverr"],
  ["upwork", "Upwork"],
  ["social", "Socials"],
  ["other", "Other"],
] as const;

export type Channel = (typeof CHANNELS)[number][0];
export const CHANNEL_KEYS = CHANNELS.map((c) => c[0]) as [Channel, ...Channel[]];

export const ACTIVITY_KINDS = [
  ["note", "Note"],
  ["message", "Message"],
  ["call", "Call"],
  ["email", "Email"],
] as const;
export type ActivityKind = (typeof ACTIVITY_KINDS)[number][0] | "stage" | "booking" | "form" | "email_out" | "email_in" | "auto" | "agent" | "visit" | "proposal" | "payment" | "contract";
export const activityLabel: Record<ActivityKind, string> = {
  note: "Note",
  message: "Message",
  call: "Call",
  email: "Email",
  stage: "Stage",
  booking: "Cal.com",
  form: "Website form",
  email_out: "Email sent",
  email_in: "Email received",
  auto: "Automatic",
  agent: "Agent",
  visit: "Visit",
  proposal: "Proposal",
  payment: "Payment",
  contract: "Contract",
};

/** The monthly targets from the growth plan. */
export const TARGETS = { messages: 500, leads: 20, calls: 8, clients: 1 } as const;

const text = (max: number) => z.string().trim().max(max, `Keep this under ${max} characters.`);

export const leadSchema = z.object({
  name: z.string().trim().min(1, "Add a name.").max(200, "Keep this under 200 characters."),
  business: text(200),
  kind: text(100),
  email: z.union([z.literal(""), z.email("That email doesn't look right.").max(200)]),
  phone: text(50),
  country: text(80),
  link: z.union([z.literal(""), z.url({ protocol: /^https?$/, message: "Start the link with https://" }).max(500)]),
  source: z.enum(SOURCE_KEYS),
  stage: z.enum(STAGE_KEYS),
  package: text(100),
  value_usd: z.coerce.number().int("Use a whole number.").min(0, "Use 0 or more.").max(1_000_000),
  lost_reason: text(300),
  next_step: text(300),
  next_step_on: z.union([z.literal(""), z.iso.date("Pick a date.")]),
  time_zone: text(60).refine((zone) => !zone || validZone(zone), "Use a time zone such as Europe/London, or leave it empty."),
  sole_trader: z.preprocess((v) => v === true || v === "on" || v === "true", z.boolean()),
  opener: text(500),
});

export type LeadInput = z.infer<typeof leadSchema>;

export type Lead = Omit<LeadInput, "next_step_on"> & {
  id: number;
  /** The partner or platform that brought them. */
  brought_by: number | null;
  /** The salesperson working them; empty when it's you. */
  assigned_to: number | null;
  stream: Stream;
  next_step_on: string | null;
  call_at: string | null;
  cal_booking_uid: string | null;
  token: string;
  research: string;
  problems: { title: string; detail: string }[];
  fit_score: number | null;
  researched_at: string | null;
  call_brief: string;
  call_brief_for: string | null;
  delivered_on: string | null;
  last_visit_at: string | null;
  site_score: number | null;
  /** Whether they can sign in to /portal as a client. */
  portal_access: boolean;
  created_at: string;
  updated_at: string;
  stage_changed_at: string;
};

export type Activity = {
  id: number;
  lead_id: number;
  kind: ActivityKind;
  body: string;
  stage: string | null;
  created_at: string;
};

/** Dates in the CRM follow your own clock (Pakistan time), not the server's. */
export const ZONE = "Asia/Karachi";
export const ZONE_OFFSET = "+05:00";

export const todayHere = (at = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: ZONE }).format(at);

export function formatDay(day: string) {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

export function formatWhen(iso: string) {
  return new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: ZONE });
}

export const usd = (n: number) => `$${n.toLocaleString("en-US")}`;
