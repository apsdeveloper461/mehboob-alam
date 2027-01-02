import { z } from "zod";
import { SITE_URL } from "@/lib/site";

/**
 * How every email looks: the brand frame around the words. Safe in the browser too, so the
 * admin can change the look and see it at once. The look itself is saved in the CRM settings
 * (key "email_look") and edited at Settings → Email look; DEFAULT_LOOK is the brand kit as it is.
 */

const hex = z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, "Use a colour like #12205a.");
const line = (max: number) => z.string().trim().max(max, `Keep this under ${max} characters.`);

/** Every logo in the brand kit (portfolio-kit/Logo), as email-sized PNGs in public/email. */
export const LOGOS = [
  ["main", "Main logo: star and name in a line"],
  ["stacked", "Stacked logo: star above the name"],
  ["name", "Name only"],
  ["star", "Star"],
  ["icon-star", "M star"],
  ["icon-round", "M icon, round"],
  ["icon-rounded", "M icon, rounded square"],
  ["icon-square", "M icon, square"],
  ["none", "No logo"],
] as const;
export type LogoKind = (typeof LOGOS)[number][0];

export const LOGO_COLOURS = [
  ["auto", "Automatic (fits the background)"],
  ["colour", "Brand colours"],
  ["dark-blue", "Dark blue"],
  ["black", "Black"],
  ["white", "White"],
] as const;

export const HEADER_BACKGROUNDS = [
  ["page", "None: logo above the card"],
  ["white", "White band at the top of the card"],
  ["navy", "Navy band"],
  ["cobalt", "Cobalt band"],
  ["saffron", "Saffron band"],
] as const;

export const LOGO_SIZES = [
  ["small", "Small"],
  ["medium", "Medium"],
  ["large", "Large"],
] as const;

/** The M icons come in one colour scheme only. */
export const singleColour = (logo: LogoKind) => logo === "icon-round" || logo === "icon-rounded" || logo === "icon-square";
/** Marks without the name in them can show your name in text beside them. */
export const markOnly = (logo: LogoKind) => logo === "star" || logo.startsWith("icon-");

/** The logo picker: each choice is a logo, with or without your name written beside it. */
export const LOGO_CHOICES: { group: "with" | "without"; logo: LogoKind; showName: boolean; label: string }[] = [
  { group: "with", logo: "main", showName: true, label: "Main logo: star and name in a line" },
  { group: "with", logo: "stacked", showName: true, label: "Stacked logo: star above the name" },
  { group: "with", logo: "name", showName: true, label: "Your name only" },
  { group: "with", logo: "star", showName: true, label: "Star with your name" },
  { group: "with", logo: "icon-star", showName: true, label: "M star with your name" },
  { group: "with", logo: "icon-round", showName: true, label: "Round M icon with your name" },
  { group: "with", logo: "icon-rounded", showName: true, label: "Rounded M icon with your name" },
  { group: "with", logo: "icon-square", showName: true, label: "Square M icon with your name" },
  { group: "without", logo: "star", showName: false, label: "Star on its own" },
  { group: "without", logo: "icon-star", showName: false, label: "M star on its own" },
  { group: "without", logo: "icon-round", showName: false, label: "Round M icon on its own" },
  { group: "without", logo: "icon-rounded", showName: false, label: "Rounded M icon on its own" },
  { group: "without", logo: "icon-square", showName: false, label: "Square M icon on its own" },
  { group: "without", logo: "none", showName: false, label: "No logo" },
];

/** Whether your name shows with this logo: built into the main, stacked and name logos, or written beside a mark. */
export const hasName = (look: Pick<Look, "logo" | "showName">) => look.logo === "main" || look.logo === "stacked" || look.logo === "name" || (markOnly(look.logo) && look.showName);

/** The choice the picker shows as selected. */
export const choiceOf = (look: Pick<Look, "logo" | "showName">) => LOGO_CHOICES.find((c) => c.logo === look.logo && (c.group === "with") === hasName(look)) ?? LOGO_CHOICES[0];

/**
 * Where a logo sits best: tall or square marks on their own (the stacked logo, a star or an M
 * icon without the name) look right centred; wide ones (a logo or mark with the name in a line)
 * line up with the text on the left.
 */
export function bestAlign(look: Pick<Look, "logo" | "showName">): "left" | "center" {
  if (look.logo === "stacked") return "center";
  if (markOnly(look.logo) && !look.showName) return "center";
  return "left";
}

export const alignOf = (look: Pick<Look, "logo" | "showName" | "align">) => (look.align === "auto" ? bestAlign(look) : look.align);

const BAND: Record<"white" | "navy" | "cobalt" | "saffron", string> = { white: "#ffffff", navy: "#12205a", cobalt: "#2347c9", saffron: "#f4b223" };

export const FONTS = [
  ["mona", "Mona Sans (the website's font)"],
  ["system", "The reader's own font"],
  ["serif", "A classic serif"],
] as const;

export const lookSchema = z.object({
  logo: z.enum(["main", "stacked", "name", "star", "icon-star", "icon-round", "icon-rounded", "icon-square", "none"]),
  logoColour: z.enum(["auto", "colour", "dark-blue", "black", "white"]),
  logoSize: z.enum(["small", "medium", "large"]),
  headerBg: z.enum(["page", "white", "navy", "cobalt", "saffron"]),
  align: z.enum(["auto", "left", "center"]),
  showName: z.boolean(),
  logoUrl: z.union([z.literal(""), z.string().trim().url("Use a full link, starting with https://.").startsWith("https://", "Use a link starting with https://.")]),
  font: z.enum(["mona", "system", "serif"]),
  ink: hex,
  accent: hex,
  highlight: hex,
  background: hex,
  rounded: z.boolean(),
  name: line(80).min(1, "Add your name."),
  tagline: line(120),
  signOff: line(60),
  showWebsite: z.boolean(),
  showSignature: z.boolean(),
});
export type Look = z.infer<typeof lookSchema>;

/** The brand kit: ink #12205a, cobalt #2347c9, saffron #f4b223 on glaze #eef3f8, Mona Sans. */
export const DEFAULT_LOOK: Look = {
  logo: "main",
  logoColour: "auto",
  logoSize: "medium",
  headerBg: "page",
  align: "auto",
  showName: true,
  logoUrl: "",
  font: "mona",
  ink: "#12205a",
  accent: "#2347c9",
  highlight: "#f4b223",
  background: "#eef3f8",
  rounded: true,
  name: "Mehboob Alam",
  tagline: "Full-stack AI engineer",
  signOff: "",
  showWebsite: true,
  showSignature: true,
};

/** A saved look, with anything missing or broken put back to the brand kit. */
export function readLook(value: unknown): Look {
  const saved = { ...(value && typeof value === "object" ? value : {}) } as Record<string, unknown>;
  // Looks saved before the logo choices had one "header" setting.
  const old = { logo: { logo: "main" }, band: { logo: "main", headerBg: "navy" }, star: { logo: "star", showName: true }, none: { logo: "none" } }[String(saved.header)];
  const parsed = lookSchema.safeParse({ ...DEFAULT_LOOK, ...old, ...saved });
  return parsed.success ? parsed.data : DEFAULT_LOOK;
}

/* ---------------------------------------------------------------- Parts */

export type Part =
  | { p: string }
  | { list: string[]; numbered?: boolean }
  | { button: { label: string; href: string } }
  | { quote: string }
  | { facts: [string, string][] }
  | { small: string };

export type Email = { subject: string; text: string; html: string };

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Escaped text with links made clickable and line breaks kept. */
function inline(text: string, look: Look) {
  return esc(text)
    .replace(/https?:\/\/[^\s<]+[^\s<.,;:!?)"']/g, (url) => `<a href="${url}" style="color:${look.accent};text-decoration:underline">${url.replace(/^https?:\/\//, "")}</a>`)
    .replace(/\n/g, "<br>");
}

/** A colour mixed toward white, for soft text and lines from the chosen ink. */
function tint(color: string, amount: number) {
  const n = parseInt(color.slice(1), 16);
  const mix = (c: number) => Math.round(c + (255 - c) * amount);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(mix);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

const STACKS: Record<Look["font"], string> = {
  mona: "'Mona Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif",
  system: "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif",
  serif: "Georgia,'Times New Roman',serif",
};

function partHtml(part: Part, look: Look) {
  const soft = tint(look.ink, 0.3);
  const radius = look.rounded ? 10 : 2;
  if ("p" in part) return `<p style="margin:0 0 16px;font-size:16px;line-height:1.65;color:${look.ink}">${inline(part.p, look)}</p>`;
  if ("small" in part) return `<p style="margin:0 0 8px;font-size:13px;line-height:1.5;color:${soft}">${inline(part.small, look)}</p>`;
  if ("list" in part) {
    const tag = part.numbered ? "ol" : "ul";
    return `<${tag} style="margin:0 0 16px;padding-left:22px;font-size:16px;line-height:1.65;color:${look.ink}">${part.list.map((li) => `<li style="margin:0 0 6px">${inline(li, look)}</li>`).join("")}</${tag}>`;
  }
  if ("button" in part)
    // The site's solid button: ink face on a coloured edge.
    return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 24px"><tr><td style="background:${look.ink};border-radius:${look.rounded ? 8 : 2}px;border-bottom:4px solid ${look.accent}"><a href="${esc(part.button.href)}" style="display:inline-block;padding:14px 24px;font-size:16px;font-weight:700;letter-spacing:0.01em;color:#ffffff;text-decoration:none">${esc(part.button.label)}</a></td></tr></table>`;
  if ("quote" in part)
    return `<div style="margin:0 0 16px;padding:12px 16px;border-left:4px solid ${look.highlight};background:${look.background};border-radius:0 ${radius}px ${radius}px 0;font-size:15px;line-height:1.6;color:${soft}">${inline(part.quote, look)}</div>`;
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 16px;font-size:15px;line-height:1.6;color:${look.ink}">${part.facts
    .map(([k, v]) => `<tr><td style="padding:3px 18px 3px 0;color:${soft};vertical-align:top;white-space:nowrap">${esc(k)}</td><td style="padding:3px 0;font-weight:600">${inline(v, look)}</td></tr>`)
    .join("")}</table>`;
}

const WIDTHS: Record<LogoKind, [number, number, number]> = {
  main: [160, 200, 250],
  stacked: [100, 130, 170],
  name: [160, 210, 260],
  star: [28, 36, 48],
  "icon-star": [32, 42, 56],
  "icon-round": [32, 42, 56],
  "icon-rounded": [32, 42, 56],
  "icon-square": [32, 42, 56],
  none: [0, 0, 0],
};

const isDark = (bg: Look["headerBg"]) => bg === "navy" || bg === "cobalt";

/** Which brand-kit file to use: the chosen colour, or white on a dark band and brand colours elsewhere. */
export function logoFile(look: Pick<Look, "logo" | "logoColour" | "headerBg">) {
  if (look.logo === "none") return "";
  if (singleColour(look.logo)) return `${look.logo}.png`;
  const colour = look.logoColour === "auto" ? (isDark(look.headerBg) ? "white" : "colour") : look.logoColour;
  return `${look.logo}-${colour}.png`;
}

function headerHtml(look: Look) {
  if (look.logo === "none" && !look.logoUrl) return "";
  const align = alignOf(look);
  const size = { small: 0, medium: 1, large: 2 }[look.logoSize];
  const width = look.logoUrl ? [120, 160, 200][size] : WIDTHS[look.logo][size];
  const src = look.logoUrl || (look.logo === "none" ? "" : `${SITE_URL}/email/${logoFile(look)}`);
  const band = look.headerBg === "page" ? "" : BAND[look.headerBg];
  const nameColour = isDark(look.headerBg) ? "#ffffff" : look.ink;
  const img = src ? `<img src="${esc(src)}" width="${width}" alt="${esc(look.name)}" style="display:block;border:0;height:auto;max-width:${width}px">` : "";
  // Marks without letters (the star, the M icons) can carry your name in text beside them.
  const withName = look.showName && markOnly(look.logo);
  const name = `<span style="font-size:${[16, 18, 22][size]}px;font-weight:800;letter-spacing:0.01em;color:${nameColour}">${esc(look.name)}</span>`;
  const inner = withName && img
    ? `<table role="presentation" cellpadding="0" cellspacing="0" ${align === "center" ? 'align="center"' : ""}><tr><td style="padding-right:12px;vertical-align:middle">${img}</td><td style="vertical-align:middle">${name}</td></tr></table>`
    : img
      ? `<table role="presentation" cellpadding="0" cellspacing="0" ${align === "center" ? 'align="center"' : ""}><tr><td>${img}</td></tr></table>`
      : name;
  const link = `<a href="${SITE_URL}" style="text-decoration:none">${inner}</a>`;
  if (!band) return `<tr><td align="${align}" style="padding:0 4px 18px;text-align:${align}">${link}</td></tr>`;
  const border = look.headerBg === "white" ? `border:1px solid ${tint(look.ink, 0.78)};border-bottom:0;` : "";
  return `<tr><td align="${align}" style="background:${band};${border}padding:24px 30px;text-align:${align};border-radius:${look.rounded ? "16px 16px 0 0" : "0"}">${link}</td></tr>`;
}

function signatureHtml(look: Look) {
  if (!look.showSignature) return "";
  const soft = tint(look.ink, 0.3);
  const site = look.showWebsite ? `<br><a href="${SITE_URL}" style="color:${look.accent};text-decoration:none">${esc(SITE_URL.replace(/^https?:\/\//, ""))}</a>` : "";
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:28px;width:100%"><tr><td colspan="2" style="border-top:1px solid ${tint(look.ink, 0.8)};padding-top:20px;font-size:0;line-height:0">&nbsp;</td></tr><tr><td width="4" style="background:${look.highlight};border-radius:2px"></td><td style="padding-left:14px;font-size:14px;line-height:1.55;color:${soft}">${look.signOff ? `${esc(look.signOff)}<br>` : ""}<strong style="font-size:15px;color:${look.ink}">${esc(look.name)}</strong>${look.tagline ? `<br>${esc(look.tagline)}` : ""}${site}</td></tr></table>`;
}

/** The whole email: header, the words on a white card, signature and a quiet footer. */
export function frame(look: Look, preheader: string, parts: Part[], footer: string) {
  const card = look.headerBg !== "page" && (look.logo !== "none" || look.logoUrl) ? `border-radius:${look.rounded ? "0 0 16px 16px" : "0"};border-top:0` : `border-radius:${look.rounded ? 16 : 2}px`;
  const font = look.font === "mona" ? `<link href="https://fonts.googleapis.com/css2?family=Mona+Sans:wght@400;600;700;800&display=swap" rel="stylesheet">` : "";
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light">${font}<title>${esc(preheader)}</title></head>
<body style="margin:0;padding:0;background:${look.background};font-family:${STACKS[look.font]}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${look.background}"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;font-family:${STACKS[look.font]}">
${headerHtml(look)}
<tr><td style="background:#ffffff;border:1px solid ${tint(look.ink, 0.78)};${card};padding:32px 30px">
${parts.map((part) => partHtml(part, look)).join("\n")}
${signatureHtml(look)}
</td></tr>
<tr><td style="padding:18px 4px;font-size:12px;line-height:1.55;color:${tint(look.ink, 0.35)}">${inline(footer, look)}</td></tr>
</table></td></tr></table></body></html>`;
}

/* ------------------------------------------------------------ Plain text */

const quoteText = (text: string) =>
  text
    .split(/\r?\n/)
    .map((l) => `> ${l}`)
    .join("\n");

export function signatureText(look: Look) {
  if (!look.showSignature) return "";
  return [look.signOff, look.name, look.tagline, look.showWebsite ? SITE_URL : ""].filter(Boolean).join("\n");
}

export function partsText(parts: Part[], look: Look) {
  const out = parts.map((part) => {
    if ("p" in part) return part.p;
    if ("small" in part) return part.small;
    if ("list" in part) return part.list.map((li, i) => `${part.numbered ? `${i + 1}.` : "-"} ${li}`).join("\n");
    if ("button" in part) return `${part.button.label}: ${part.button.href}`;
    if ("quote" in part) return quoteText(part.quote);
    return part.facts.map(([k, v]) => `${k}: ${v}`).join("\n");
  });
  const signature = signatureText(look);
  return [...out, ...(signature ? [signature] : [])].join("\n\n");
}

export function build(look: Look, subject: string, preheader: string, parts: Part[], footer: string): Email {
  return { subject, text: `${partsText(parts, look)}\n\n--\n${footer}`, html: frame(look, preheader, parts, footer) };
}

/* ------------------------------------------------- Written emails (CRM) */

const BUTTON = /^\[([^\]]{1,80})\]\((https?:\/\/[^\s)]+)\)$/;

/**
 * Turns an email written as plain text into parts: blank lines split paragraphs, lines starting
 * with "- " or "1. " become lists, and a line like [Book a call](https://...) becomes a button.
 */
export function textToParts(body: string): Part[] {
  return body
    .replace(/\r\n/g, "\n")
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .flatMap((block): Part[] => {
      const lines = block.split("\n").map((l) => l.trim());
      const button = lines.length === 1 && lines[0].match(BUTTON);
      if (button) return [{ button: { label: button[1], href: button[2] } }];
      if (lines.every((l) => /^[-•*]\s+/.test(l))) return [{ list: lines.map((l) => l.replace(/^[-•*]\s+/, "")) }];
      if (lines.every((l) => /^\d+[.)]\s+/.test(l))) return [{ list: lines.map((l) => l.replace(/^\d+[.)]\s+/, "")), numbered: true }];
      if (lines.every((l) => l.startsWith(">"))) return [{ quote: lines.map((l) => l.replace(/^>\s?/, "")).join("\n") }];
      return [{ p: block }];
    });
}

/** An email written in the CRM (a template or a one-off), in the brand frame. */
export function writtenEmail(look: Look, subject: string, body: string, footer: string): Email {
  const parts = textToParts(body);
  const first = parts.find((p): p is { p: string } => "p" in p);
  const preheader = (parts.find((p, i) => "p" in p && i > 0 && p !== first) as { p: string } | undefined)?.p ?? first?.p ?? subject;
  return {
    subject,
    // Plain text keeps the words exactly as written, buttons shown as "label: link".
    text: `${body.replace(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/gm, "$1: $2").trim()}${signatureText(look) ? `\n\n${signatureText(look)}` : ""}\n\n${footer}`,
    html: frame(look, preheader.slice(0, 140), parts, footer.replace(/^--\n/, "")),
  };
}
