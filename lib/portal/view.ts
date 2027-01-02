/**
 * Pure helpers for the portal: matching a partner's lead against the CRM, what a
 * partner may see of a sale's money, and the words a client sees for their
 * project and payments. Nothing here reaches the database or imports from "@/",
 * so scripts/test-portal.mts runs it as is.
 */
import type { Breakdown } from "../crm/money";

/* ------------------------------------------------------- Who gets credit */

/** The last nine digits, so "+44 7700 900123" and "07700 900123" match. Too short to trust gives "". */
export function phoneKey(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.length >= 7 ? digits.slice(-9) : "";
}

export type Contact = { email: string; phone: string; link: string };

/**
 * The existing lead a new one repeats, by email, phone or website, or null.
 * The first to bring a lead owns it, so a repeat is never added again.
 */
export function knownLead<T extends Contact & { id: number }>(candidate: Contact, existing: T[], siteKey: (link: string) => string): T | null {
  const email = candidate.email.trim().toLowerCase();
  const phone = phoneKey(candidate.phone);
  const site = candidate.link ? siteKey(candidate.link) : "";
  for (const lead of existing) {
    if (email && lead.email.trim().toLowerCase() === email) return lead;
    if (phone && phoneKey(lead.phone) === phone) return lead;
    if (site && lead.link && siteKey(lead.link) === site) return lead;
  }
  return null;
}

/* ------------------------------------------------------- A partner's view */

export type ShareWho = { id: number; person_id: number; role: string; job_title: string };

const roleWord = (who: ShareWho | undefined, fallback: string) => {
  if (!who) return fallback;
  if (who.role === "developer") return who.job_title || "Developer";
  if (who.role === "salesperson") return "Salesperson";
  if (who.role === "partner") return "Partner";
  return fallback;
};

/**
 * The sale's full money, as a partner sees it: their own lines say "You", and
 * everyone else on the sale shows only as their role, never their name.
 */
export function partnerBreakdown(b: Breakdown, shares: ShareWho[], mine: Set<number>): Breakdown {
  const byShare = new Map(shares.map((s) => [s.id, s]));
  const relabel = <T extends { id?: number; label: string; detail?: string }>(s: T, fallback: string): T => {
    const who = s.id == null ? undefined : byShare.get(s.id);
    if (who && mine.has(who.person_id)) return { ...s, label: "You" };
    return { ...s, label: roleWord(who, fallback) };
  };
  return { ...b, work: b.work.map((s) => relabel(s, "Work")), commissions: b.commissions.map((s) => relabel(s, "Commission")) };
}

/* -------------------------------------------------------- A client's view */

export type WorkState = "todo" | "in_progress" | "delivered";

/** One line on where the project stands. */
export function projectStatus(deliveredOn: string | null, work: WorkState[]): { label: string; tone: "success" | "info" | "pending" } {
  if (deliveredOn) return { label: "Delivered", tone: "success" };
  if (work.length && work.every((w) => w === "delivered")) return { label: "Being checked before delivery", tone: "info" };
  if (work.some((w) => w !== "todo")) return { label: "In progress", tone: "info" };
  return { label: "Starting soon", tone: "pending" };
}

export type PaymentLike = { status: "planned" | "invoiced" | "paid" | "cancelled"; due_on: string | null; paid_on: string | null; client_says_paid_at?: string | null };

/** How a payment reads to the client who makes it. */
export function paymentState(p: PaymentLike, today: string, day: (iso: string) => string = (iso) => iso): { label: string; tone: "success" | "warning" | "danger" | "neutral" } {
  if (p.status === "paid") return { label: p.paid_on ? `Paid ${day(p.paid_on)}` : "Paid", tone: "success" };
  // They pressed "I've paid": it's with you to check, so it's neither due nor late for them.
  if (p.status === "invoiced" && p.client_says_paid_at) return { label: "Checking your payment", tone: "neutral" };
  if (p.status === "invoiced" && p.due_on && p.due_on < today) return { label: `Late, was due ${day(p.due_on)}`, tone: "danger" };
  if (p.status === "invoiced") return { label: p.due_on ? `Due ${day(p.due_on)}` : "Due now", tone: "warning" };
  return { label: "Later", tone: "neutral" };
}

/** The names other tools use for each field, so a partner's CRM can send what it already has. */
const ALIASES: Record<string, string[]> = {
  name: ["name", "full_name", "fullname", "contact_name", "contact"],
  first: ["first_name", "firstname", "given_name"],
  last: ["last_name", "lastname", "family_name", "surname"],
  business: ["business", "company", "company_name", "organization", "organisation"],
  email: ["email", "email_address", "work_email"],
  phone: ["phone", "phone_number", "mobile", "whatsapp", "telephone"],
  link: ["website", "link", "url", "site", "company_website"],
  country: ["country", "country_name"],
  note: ["note", "notes", "message", "description", "comments", "details"],
};

/** Turns whatever the partner's tool sent into the lead form's fields. */
export function leadFields(body: Record<string, unknown>): Record<string, string> {
  const flat = new Map<string, string>();
  for (const [k, v] of Object.entries(body)) {
    if (typeof v === "string" || typeof v === "number") flat.set(k.toLowerCase().replace(/[\s-]+/g, "_"), String(v).trim());
  }
  const pick = (field: string) => ALIASES[field].map((k) => flat.get(k)).find((v) => v) ?? "";
  const name = pick("name") || [pick("first"), pick("last")].filter(Boolean).join(" ") || pick("business");
  return { name, business: pick("business"), email: pick("email"), phone: pick("phone"), link: pick("link"), country: pick("country"), note: pick("note") };
}
