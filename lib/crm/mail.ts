import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * The CRM's link to Resend, which sends the mail and passes replies back.
 * Settings (all server-only, set in Vercel):
 * - RESEND_API_KEY: a sending key from resend.com
 * - MAIL_FROM: who the mail is from, e.g. "Mehboob Alam <mehboob@hello.example.dev>"
 * - RESEND_WEBHOOK_SECRET: the signing secret of the webhook pointing at /hooks/resend
 */

const API = "https://api.resend.com";
const apiKey = () => process.env.RESEND_API_KEY ?? "";
export const mailFrom = () => (process.env.MAIL_FROM ?? "").trim();

/** The bare address inside MAIL_FROM. */
export const fromAddress = () => (mailFrom().match(/<([^>]+)>/)?.[1] ?? mailFrom()).trim().toLowerCase();
export const fromDomain = () => fromAddress().split("@")[1] ?? "";

export const mailReady = () => Boolean(apiKey() && /^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$/.test(fromAddress()));
export const webhookReady = () => Boolean(process.env.RESEND_WEBHOOK_SECRET);

export type Outgoing = {
  to: string;
  subject: string;
  text: string;
  /** A branded HTML version. Mail apps show it; the text stays as the fallback. */
  html?: string;
  /** Where replies go. Defaults to the sending address. */
  replyTo?: string;
  /** Message-ID of the mail being answered, so it lands in the same thread. */
  inReplyTo?: string;
  headers?: Record<string, string>;
  /** Kept with the message at Resend, to match delivery events back to it. */
  tags?: Record<string, string>;
  /** Files sent with it, like a proposal's PDF. Resend allows 40 MB in all. */
  attachments?: { filename: string; content: Buffer }[];
};

async function call<T>(path: string, init: RequestInit & { idempotencyKey?: string } = {}): Promise<T> {
  const response = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${apiKey()}`,
      "Content-Type": "application/json",
      ...(init.idempotencyKey ? { "Idempotency-Key": init.idempotencyKey } : {}),
      ...init.headers,
    },
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });
  const body = (await response.json().catch(() => ({}))) as T & { message?: string; name?: string };
  if (!response.ok) throw new Error(`Resend: ${body.message ?? body.name ?? response.statusText}`.slice(0, 500));
  return body;
}

/** Sends one email (plain text, plus HTML when given). The key makes a retry of the same email a no-op at Resend. */
export async function sendMail(mail: Outgoing, idempotencyKey: string): Promise<{ id: string }> {
  if (!mailReady()) throw new Error("Email isn't set up yet. Add RESEND_API_KEY and MAIL_FROM.");
  const headers: Record<string, string> = { ...mail.headers };
  if (mail.inReplyTo) {
    headers["In-Reply-To"] = mail.inReplyTo;
    headers.References = mail.inReplyTo;
  }
  return call<{ id: string }>("/emails", {
    method: "POST",
    idempotencyKey,
    body: JSON.stringify({
      from: mailFrom(),
      to: [mail.to],
      reply_to: mail.replyTo || fromAddress(),
      subject: mail.subject,
      text: mail.text,
      ...(mail.html ? { html: mail.html } : {}),
      headers,
      tags: Object.entries(mail.tags ?? {}).map(([name, value]) => ({ name, value })),
      ...(mail.attachments?.length ? { attachments: mail.attachments.map((a) => ({ filename: a.filename, content: a.content.toString("base64") })) } : {}),
    }),
  });
}

export type Received = {
  id: string;
  from: string;
  to: string[];
  subject: string;
  text: string | null;
  html: string | null;
  message_id: string;
  headers?: Record<string, string>;
};

/** The full text of a mail Resend received; the webhook itself only names it. */
export const getReceived = (id: string) => call<Received>(`/emails/receiving/${encodeURIComponent(id)}`);

/**
 * Resend signs webhooks the Svix way: HMAC-SHA256 over "id.timestamp.body" with
 * the secret after "whsec_", sent as one or more "v1,<base64>" values.
 */
export function verifyWebhook(body: string, headers: Headers): boolean {
  const secret = process.env.RESEND_WEBHOOK_SECRET ?? "";
  const id = headers.get("svix-id") ?? "";
  const timestamp = headers.get("svix-timestamp") ?? "";
  const signatures = headers.get("svix-signature") ?? "";
  if (!secret || !id || !/^\d+$/.test(timestamp) || !signatures) return false;
  // Older than five minutes, or from the future: refused, so a copied request can't be replayed.
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;
  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const expected = createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest();
  return signatures.split(" ").some((part) => {
    const [version, value] = part.split(",");
    if (version !== "v1" || !value) return false;
    const given = Buffer.from(value, "base64");
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
}

/** The address inside "Name <address>". */
export const bareAddress = (value: string) => (value.match(/<([^>]+)>/)?.[1] ?? value).trim().toLowerCase();

/** Plain text from an HTML-only email, good enough to read in the CRM. */
export function htmlToText(html: string) {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** The new part of a reply, without the quoted mail below "On ... wrote:". */
export function withoutQuote(text: string) {
  const lines = text.split(/\r?\n/);
  const cut = lines.findIndex((line, i) => /^On .+wrote:\s*$/.test(line) || (/^On .+/.test(line) && /wrote:\s*$/.test(lines[i + 1] ?? "")) || /^-{2,}\s*Original Message/i.test(line) || /^From: .+/.test(line));
  const kept = (cut > 0 ? lines.slice(0, cut) : lines).filter((line) => !line.startsWith(">"));
  return kept.join("\n").trim();
}
