/**
 * Pure helpers for the lead finder: reading Google's answer, and finding a
 * business's name, email and phone on its own website. Nothing here reaches
 * the network or imports from "@/", so scripts/test-finder.mts runs it as is.
 */

/** The fields asked of Google. One of them (website, phone) makes each page of 20 one "Text Search Enterprise" request. */
export const FIELD_MASK = [
  "places.id",
  "places.displayName",
  "places.formattedAddress",
  "places.websiteUri",
  "places.nationalPhoneNumber",
  "places.businessStatus",
  "places.googleMapsUri",
  "nextPageToken",
].join(",");

/** Countries to search in. The zone is saved on the lead only where the country has one. */
export const REGIONS = [
  ["GB", "United Kingdom", "Europe/London"],
  ["US", "United States", ""],
  ["CA", "Canada", ""],
  ["AU", "Australia", ""],
  ["IE", "Ireland", "Europe/Dublin"],
  ["NZ", "New Zealand", "Pacific/Auckland"],
  ["AE", "United Arab Emirates", "Asia/Dubai"],
  ["SG", "Singapore", "Asia/Singapore"],
  ["ZA", "South Africa", "Africa/Johannesburg"],
  ["PK", "Pakistan", "Asia/Karachi"],
] as const;
export const REGION_CODES = REGIONS.map((r) => r[0]);
export const regionOf = (code: string) => REGIONS.find((r) => r[0] === code);

/** A business as Google shows it. Shown on the page only: Google's terms don't allow keeping anything but the place ID. */
export type FoundPlace = { placeId: string; name: string; address: string; website: string; phone: string; mapsUrl: string };

export function searchBody(input: { what: string; place: string; region: string; pageToken?: string }) {
  return {
    textQuery: `${input.what.trim()} in ${input.place.trim()}`,
    pageSize: 20,
    languageCode: "en",
    ...(input.region ? { regionCode: input.region } : {}),
    ...(input.pageToken ? { pageToken: input.pageToken } : {}),
  };
}

export const mapsUrl = (placeId: string, name: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name || "place")}&query_place_id=${encodeURIComponent(placeId)}`;

type GooglePlace = {
  id?: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  websiteUri?: string;
  nationalPhoneNumber?: string;
  businessStatus?: string;
  googleMapsUri?: string;
};

/** Google's answer as rows. Businesses that have closed for good are left out. */
export function placesFrom(json: unknown): { places: FoundPlace[]; nextPageToken: string } {
  const body = (json ?? {}) as { places?: GooglePlace[]; nextPageToken?: string };
  const places = (Array.isArray(body.places) ? body.places : [])
    .filter((p) => p.id && p.businessStatus !== "CLOSED_PERMANENTLY")
    .map((p) => {
      const name = p.displayName?.text?.trim() ?? "";
      const website = /^https?:\/\//i.test(p.websiteUri ?? "") ? p.websiteUri! : "";
      return {
        placeId: p.id!,
        name,
        address: p.formattedAddress ?? "",
        website,
        phone: p.nationalPhoneNumber ?? "",
        mapsUrl: /^https:\/\/(maps\.google\.com|www\.google\.com\/maps)/.test(p.googleMapsUri ?? "") ? p.googleMapsUri! : mapsUrl(p.id!, name),
      };
    });
  return { places, nextPageToken: typeof body.nextPageToken === "string" ? body.nextPageToken : "" };
}

/** Hosts that hold many businesses' pages, where the path tells them apart. */
const SHARED_HOSTS =
  /(^|\.)(facebook\.com|fb\.com|instagram\.com|linkedin\.com|twitter\.com|x\.com|tiktok\.com|youtube\.com|linktr\.ee|business\.site|sites\.google\.com|google\.com|yelp\.com|wixsite\.com|square\.site|wordpress\.com|blogspot\.com|godaddysites\.com|weebly\.com|carrd\.co)$/i;

/** A website reduced to what identifies the business: its own domain, or the page on a shared host. */
export function siteKey(link: string) {
  try {
    const url = new URL(/^https?:\/\//i.test(link) ? link : `https://${link}`);
    const host = url.hostname.replace(/^www\./, "").toLowerCase();
    return SHARED_HOSTS.test(host) ? `${host}${url.pathname.replace(/\/+$/, "").toLowerCase()}` : host;
  } catch {
    return "";
  }
}

const decode = (s: string) =>
  s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ");

const safeUri = (s: string) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

/** Cloudflare hides emails as hex, the first byte being the key for the rest. */
export function decodeCfEmail(hex: string) {
  if (!/^[0-9a-f]+$/i.test(hex) || hex.length < 4 || hex.length % 2) return "";
  const key = parseInt(hex.slice(0, 2), 16);
  let out = "";
  for (let i = 2; i < hex.length; i += 2) out += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16) ^ key);
  return out;
}

const EMAIL_SHAPE = /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,24}$/;
const NOT_AN_INBOX =
  /\.(png|jpe?g|gif|webp|svg|css|js)$|@(example|domain|email|yourdomain|yoursite|company|sentry|sentry-next|wixpress|mysite)\.|^(no-?reply|do-?not-?reply|user|name|your|you|username|email)@/;
const SHARED_INBOX = /^(info|hello|hi|contact|office|enquiries|enquiry|inquiries|reception|admin|mail|bookings?|appointments?|team|sales|support|care)@/;

/** Emails published on a page, best first: the business's own domain, then shared inboxes, then the rest. */
export function findEmails(html: string, host: string): string[] {
  const site = host.replace(/^www\./, "").toLowerCase();
  const found = new Map<string, number>();
  const add = (raw: string, weight: number) => {
    const email = safeUri(raw)
      .trim()
      .toLowerCase()
      .replace(/^mailto:/, "")
      .split("?")[0];
    if (!EMAIL_SHAPE.test(email) || NOT_AN_INBOX.test(email)) return;
    const domain = email.split("@")[1];
    let score = weight;
    if (domain === site || domain.endsWith(`.${site}`) || site.endsWith(`.${domain}`)) score += 10;
    if (SHARED_INBOX.test(email)) score += 3;
    found.set(email, Math.max(found.get(email) ?? 0, score));
  };
  for (const m of html.matchAll(/href\s*=\s*["']\s*mailto:([^"'?#\s]+)/gi)) add(decode(m[1]), 5);
  for (const m of html.matchAll(/data-cfemail\s*=\s*["']([0-9a-f]+)["']/gi)) add(decodeCfEmail(m[1]), 5);
  for (const m of html.matchAll(/email-protection#([0-9a-f]+)/gi)) add(decodeCfEmail(m[1]), 5);
  // Written-out addresses, including "info [at] site [dot] com". Page scripts are skipped, structured data kept.
  const text = decode(html.replace(/<script(?![^>]*ld\+json)[^>]*>[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " "))
    .replace(/\s*[[(]\s*at\s*[\])]\s*/gi, "@")
    .replace(/\s*[[(]\s*dot\s*[\])]\s*/gi, ".");
  for (const m of text.matchAll(/[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,24}/gi)) add(m[0], 1);
  return [...found.entries()].sort((a, b) => b[1] - a[1]).map(([email]) => email);
}

/** Links to the contact or about page on the same site, contact pages first. */
export function contactLinks(html: string, base: URL): string[] {
  const home = base.hostname.replace(/^www\./, "");
  const links = new Map<string, number>();
  for (const m of html.matchAll(/<a\b[^>]*?href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const words = `${m[1]} ${m[2].replace(/<[^>]+>/g, " ")}`;
    const rank = /contact|get-in-touch|get in touch|kontakt|enquir|reach us|book/i.test(words) ? 2 : /about|impressum|team/i.test(words) ? 1 : 0;
    if (!rank) continue;
    try {
      const url = new URL(decode(m[1]).trim(), base);
      if (!/^https?:$/.test(url.protocol) || url.hostname.replace(/^www\./, "") !== home) continue;
      url.hash = "";
      const key = url.toString();
      if (key.replace(/\/$/, "") === base.toString().replace(/\/$/, "")) continue;
      links.set(key, Math.max(links.get(key) ?? 0, rank));
    } catch {
      // Not a link that can be followed.
    }
  }
  return [...links.entries()].sort((a, b) => b[1] - a[1]).map(([url]) => url);
}

const metaContent = (html: string, name: string) => {
  const tag = html.match(new RegExp(`<meta[^>]+(?:name|property)\\s*=\\s*["']${name}["'][^>]*>`, "i"))?.[0] ?? "";
  return decode(tag.match(/content\s*=\s*["']([^"']*)["']/i)?.[1] ?? "").trim();
};

/** A page put up to stop automatic visitors (Cloudflare and the like), not the business's own. */
export function botWall(html: string, status: number) {
  if (/<title[^>]*>\s*(just a moment|attention required|access denied|checking your browser|ddos-guard|pardon our interruption)/i.test(html)) return true;
  return status >= 400 && /cf-chl|challenge-platform|_incapsula_|captcha-delivery|px-captcha/i.test(html);
}

const NOT_A_NAME = /^(just a moment|attention required|access denied|forbidden|40[34]\b|not found|page not found|site not found|error|account suspended|coming soon|under construction)/i;

/** The business's name as its own site gives it, or the domain when it gives none. */
export function siteName(html: string, host: string) {
  const fallback = host.replace(/^www\./, "");
  const own = metaContent(html, "og:site_name");
  if (own) return own.slice(0, 200);
  const title = decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "")
    .replace(/\s+/g, " ")
    .trim();
  if (NOT_A_NAME.test(title)) return fallback;
  const part = title
    .split(/\s*[|–—·•]\s*|\s+[-:]\s+/)
    .map((s) => s.trim())
    .find((s) => s && !/^(home|home ?page|welcome|index|official (web)?site)$/i.test(s));
  return (part && part.length <= 80 ? part : fallback).slice(0, 200);
}

/** The first tap-to-call number on the page. */
export function sitePhone(html: string) {
  const raw = html.match(/href\s*=\s*["']\s*tel:([^"']+)["']/i)?.[1] ?? "";
  return safeUri(decode(raw))
    .replace(/[^\d+()\s.-]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 50);
}

/** Google's error, in words for the finder page. */
export function googleError(status: number, body: unknown) {
  const said = ((body as { error?: { message?: string } } | null)?.error?.message ?? "").slice(0, 200);
  if (status === 403 || status === 401) return `Google refused the key. Check that "Places API (New)" is turned on for it and that billing is set up.${said ? ` Google said: ${said}` : ""}`;
  if (status === 429) return "Google is limiting searches right now. Try again in a minute.";
  if (status === 400) return `Google couldn't read that search.${said ? ` Google said: ${said}` : ""}`;
  return `Google didn't answer properly (${status}). Try again.`;
}
