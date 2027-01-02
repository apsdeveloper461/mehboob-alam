import { z } from "zod";
import { SITE_URL } from "@/lib/site";
import { DEFAULT_LOOK, logoFile, lookSchema, markOnly, type Look, type LogoKind } from "@/lib/email-look";

/**
 * How proposals, contracts, invoices and receipts look: the same brand choices as your emails
 * (logo, colours, font), plus what only paper needs. Saved in the CRM settings ("document_look")
 * and edited at Admin → Document look. Starts from your email look, so the two match. Safe in
 * the browser, so the editor can redraw the preview as you change things.
 */

const line = (max: number) => z.string().trim().max(max, `Keep this under ${max} characters.`);

export const PAPER = [
  ["a4", "A4 (most of the world)"],
  ["letter", "US Letter (United States, Canada)"],
] as const;

export const docLookSchema = lookSchema.omit({ signOff: true }).extend({
  paper: z.enum(["a4", "letter"]),
  footer: line(300),
  pageNumbers: z.boolean(),
});
export type DocLook = z.infer<typeof docLookSchema>;

/** The document look that matches an email look. */
export function fromEmailLook(look: Look): DocLook {
  const { signOff: _signOff, ...rest } = look;
  return { ...rest, paper: "a4", footer: "", pageNumbers: true };
}

export const DEFAULT_DOC_LOOK = fromEmailLook(DEFAULT_LOOK);

/** A saved document look. Each choice that is missing or broken is taken from the email look. */
export function readDocLook(value: unknown, emailLook: Look = DEFAULT_LOOK): DocLook {
  const base = fromEmailLook(emailLook);
  const saved = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const shape = docLookSchema.shape as Record<string, z.ZodType>;
  const kept = Object.fromEntries(Object.entries(saved).filter(([key, v]) => key in shape && shape[key].safeParse(v).success));
  const parsed = docLookSchema.safeParse({ ...base, ...kept });
  return parsed.success ? parsed.data : base;
}

/* ------------------------------------------------------------------ Logo */

const RATIO: Record<LogoKind, number> = { main: 600 / 98, stacked: 400 / 209, name: 600 / 60, star: 1, "icon-star": 1, "icon-round": 1, "icon-rounded": 1, "icon-square": 1, none: 1 };
const WIDTH: Record<LogoKind, [number, number, number]> = {
  main: [130, 165, 205],
  stacked: [80, 105, 135],
  name: [140, 180, 225],
  star: [24, 30, 40],
  "icon-star": [28, 36, 46],
  "icon-round": [28, 36, 46],
  "icon-rounded": [28, 36, 46],
  "icon-square": [28, 36, 46],
  none: [0, 0, 0],
};

/** Band colours behind the logo, as in the email look. */
export const BANDS = { white: "#ffffff", navy: "#12205a", cobalt: "#2347c9", saffron: "#f4b223" } as const;
export const darkBand = (look: Pick<DocLook, "headerBg">) => look.headerBg === "navy" || look.headerBg === "cobalt";

/**
 * The logo a document shows: a brand-kit file from public/email (or your own logo's link), its
 * size in points, and whether your name is written beside it. Null when there's no logo.
 */
export function docLogo(look: DocLook): { src: string; file: string | null; width: number; height: number | null; nameBeside: boolean } | null {
  const size = { small: 0, medium: 1, large: 2 }[look.logoSize];
  if (look.logoUrl) return { src: look.logoUrl, file: null, width: [110, 140, 180][size], height: null, nameBeside: false };
  if (look.logo === "none") return null;
  const file = logoFile(look);
  const width = WIDTH[look.logo][size];
  return { src: `/email/${file}`, file, width, height: Math.round((width / RATIO[look.logo]) * 10) / 10, nameBeside: look.showName && markOnly(look.logo) };
}

/** A colour mixed toward white, for soft text and lines from the chosen ink. */
export function tint(color: string, amount: number) {
  const n = parseInt(color.slice(1), 16);
  const mix = (c: number) => Math.round(c + (255 - c) * amount);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(mix);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

/** The colours a document is drawn with, worked out once from the look. */
export function palette(look: DocLook) {
  return {
    ink: look.ink,
    soft: tint(look.ink, 0.32),
    faint: tint(look.ink, 0.55),
    line: tint(look.ink, 0.82),
    panel: look.background,
    accent: look.accent,
    highlight: look.highlight,
    stamp: {
      good: ["#166a43", "#e7f5ee"],
      due: [look.ink, tint(look.ink, 0.92)],
      late: ["#b42318", "#fdecea"],
      void: [tint(look.ink, 0.35), tint(look.ink, 0.92)],
    } as Record<"good" | "due" | "late" | "void", [string, string]>,
  };
}

/* ------------------------------------------------------------ Your details */

const email = z.union([z.literal(""), z.string().trim().email("Use an email address like you@yourdomain.com.").max(200)]);
const link = z.union([z.literal(""), z.string().trim().url("Use a full link, starting with https://.").startsWith("https://", "Use a link starting with https://.").max(500)]);

/**
 * Who the documents are from, shown in their header, and how your invoices and payout receipts are numbered and
 * when they're due. You type all of it; nothing here is guessed. How clients pay is set on each
 * payment method, in your own words.
 */
export const detailsSchema = z.object({
  name: line(120).min(1, "Add the name documents come from."),
  email,
  phone: line(40),
  website: link,
  address: line(400),
  note: line(300),
  /** The start of every invoice number, like INV in INV-2027-0001. The database reads it too. */
  invoicePrefix: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{1,10}$/, "Use 1 to 10 letters or digits, like INV."),
  /** The start of every payout receipt number, like PAY in PAY-2027-0001. The database reads it too. */
  payoutPrefix: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{1,10}$/, "Use 1 to 10 letters or digits, like PAY."),
  /** Days a client has to pay an invoice. */
  dueDays: z.coerce.number().int("Use a whole number of days.").min(0, "Use 0 days or more.").max(90, "Keep it to 90 days or less."),
});
export type DocDetails = z.infer<typeof detailsSchema>;

export const DEFAULT_DETAILS: DocDetails = { name: DEFAULT_LOOK.name, email: "", phone: "", website: SITE_URL, address: "", note: "", invoicePrefix: "INV", payoutPrefix: "PAY", dueDays: 7 };

export function readDetails(value: unknown): DocDetails {
  const saved = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const parsed = detailsSchema.safeParse({ ...DEFAULT_DETAILS, ...saved });
  return parsed.success ? parsed.data : DEFAULT_DETAILS;
}

/** The lines under your name in a document's header. */
export const detailLines = (d: DocDetails) => [d.email, d.phone, d.website.replace(/^https?:\/\//, "").replace(/\/$/, ""), ...d.address.split("\n")].map((l) => l.trim()).filter(Boolean);
