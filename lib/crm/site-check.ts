import "server-only";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

/**
 * Looks at a public website the way a visitor would and lists what could be
 * better. Used by the research agent and the free website check on /hire.
 * Only public addresses are fetched: private, local and cloud-internal ones
 * are refused, at every redirect, so the check can't be pointed inward.
 */

export type SiteReport = {
  url: string;
  finalUrl: string;
  ok: boolean;
  status: number;
  ms: number;
  kb: number;
  https: boolean;
  title: string;
  description: string;
  mobileReady: boolean;
  booking: boolean;
  contactForm: boolean;
  clickToCall: boolean;
  images: number;
  imagesWithoutAlt: number;
  scripts: number;
  builtWith: string;
  text: string;
  problems: { key: string; title: string; detail: string }[];
  error?: string;
};

const MAX_BYTES = 2_000_000;

function privateAddress(ip: string) {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split(".").map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  const v6 = ip.toLowerCase();
  if (v6.startsWith("::ffff:")) return privateAddress(v6.slice(7));
  return v6 === "::1" || v6 === "::" || v6.startsWith("fc") || v6.startsWith("fd") || v6.startsWith("fe80") || v6.startsWith("ff");
}

/** Refuses anything that isn't a plain public http(s) address. */
export async function publicUrl(raw: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`);
  } catch {
    throw new Error("That isn't a web address.");
  }
  if (!["http:", "https:"].includes(url.protocol)) throw new Error("Only http and https addresses can be checked.");
  if (url.username || url.password) throw new Error("Addresses with a login in them can't be checked.");
  if (url.port && !["80", "443"].includes(url.port)) throw new Error("Only normal web ports can be checked.");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (!host.includes(".") || /\.(local|internal|localhost|lan|home|corp)$/i.test(host)) throw new Error("That address isn't public.");
  const addresses = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
  if (!addresses.length) throw new Error("That address doesn't exist.");
  if (addresses.some((a) => privateAddress(a.address))) throw new Error("That address isn't public.");
  return url;
}

async function readCapped(response: Response) {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (size < MAX_BYTES) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.length;
  }
  await reader.cancel().catch(() => {});
  return new TextDecoder("utf-8", { fatal: false }).decode(Buffer.concat(chunks));
}

const attr = (tag: string, name: string) => tag.match(new RegExp(`${name}\\s*=\\s*["']([^"']*)["']`, "i"))?.[1] ?? "";
const decode = (s: string) => s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ");

export type Page = { finalUrl: URL; status: number; ok: boolean; html: string; ms: number };

/** Fetches one public page as a visitor would, checking every redirect. Throws an error in plain words. */
export async function fetchPage(raw: string, timeoutMs = 12_000): Promise<Page> {
  let url = await publicUrl(raw);
  const started = Date.now();
  let response: Response | null = null;
  try {
    for (let hop = 0; hop < 5; hop++) {
      response = await fetch(url, {
        redirect: "manual",
        headers: { "User-Agent": "Mozilla/5.0 (compatible; SiteCheck/1.0)", Accept: "text/html,application/xhtml+xml" },
        signal: AbortSignal.timeout(timeoutMs),
        cache: "no-store",
      });
      const next = response.headers.get("location");
      if (response.status >= 300 && response.status < 400 && next) {
        url = await publicUrl(new URL(next, url).toString());
        continue;
      }
      break;
    }
  } catch (error) {
    throw new Error(error instanceof Error && error.name === "TimeoutError" ? `The site took more than ${Math.round(timeoutMs / 1000)} seconds to answer.` : "The site couldn't be reached.");
  }
  if (!response) throw new Error("The site couldn't be reached.");
  const html = /html|xml|text/i.test(response.headers.get("content-type") ?? "html") ? await readCapped(response) : "";
  return { finalUrl: url, status: response.status, ok: response.ok, html, ms: Date.now() - started };
}

export async function checkSite(raw: string): Promise<SiteReport> {
  return (await checkSiteWithPage(raw)).report;
}

/** The check, and the page it read, for callers that look for more on it (the lead finder). */
export async function checkSiteWithPage(raw: string): Promise<{ report: SiteReport; page: Page | null }> {
  const base: SiteReport = { url: raw, finalUrl: raw, ok: false, status: 0, ms: 0, kb: 0, https: false, title: "", description: "", mobileReady: false, booking: false, contactForm: false, clickToCall: false, images: 0, imagesWithoutAlt: 0, scripts: 0, builtWith: "", text: "", problems: [] };
  let page: Page;
  try {
    page = await fetchPage(raw);
  } catch (error) {
    return { report: { ...base, error: error instanceof Error ? error.message : "That address can't be checked." }, page: null };
  }
  const { finalUrl: url, html, ms } = page;
  const head = html.match(/<head[\s\S]*?<\/head>/i)?.[0] ?? html.slice(0, 20000);
  const metas = head.match(/<meta[^>]+>/gi) ?? [];
  const meta = (name: string) => decode(attr(metas.find((m) => new RegExp(`(name|property)\\s*=\\s*["']${name}["']`, "i").test(m)) ?? "", "content")).trim();
  const imgs = html.match(/<img\b[^>]*>/gi) ?? [];
  const lower = html.toLowerCase();
  const text = decode(
    html
      .replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " "),
  )
    .trim()
    .slice(0, 6000);

  const report: SiteReport = {
    ...base,
    finalUrl: url.toString(),
    ok: page.ok,
    status: page.status,
    ms,
    kb: Math.round(Buffer.byteLength(html) / 1024),
    https: url.protocol === "https:",
    title: decode(head.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "").trim().slice(0, 200),
    description: (meta("description") || meta("og:description")).slice(0, 300),
    mobileReady: /width\s*=\s*device-width/i.test(meta("viewport")),
    booking: /(calendly|cal\.com|acuityscheduling|setmore|simplybook|square ?appointments|fresha|booksy|vagaro|zocdoc|doctolib|opentable|resy|book (now|online|an appointment)|online booking)/i.test(lower),
    contactForm: /<form\b/i.test(html) && /(type\s*=\s*["']email["']|name\s*=\s*["'][^"']*(email|message)[^"']*["'])/i.test(html),
    clickToCall: /href\s*=\s*["']tel:/i.test(html),
    images: imgs.length,
    imagesWithoutAlt: imgs.filter((i) => !/\balt\s*=\s*["'][^"']+["']/i.test(i)).length,
    scripts: (html.match(/<script\b/gi) ?? []).length,
    builtWith: meta("generator").slice(0, 60) || (lower.includes("wp-content") ? "WordPress" : lower.includes("wix.com") ? "Wix" : lower.includes("squarespace") ? "Squarespace" : lower.includes("shopify") ? "Shopify" : ""),
    text,
  };

  const problems: SiteReport["problems"] = [];
  if (!report.ok) problems.push({ key: "down", title: "The site gives an error", detail: `It answered with status ${report.status}, so visitors may see an error page.` });
  if (!report.https) problems.push({ key: "https", title: "Not secure", detail: "It doesn't use https, so browsers mark it as not secure." });
  if (ms > 2500) problems.push({ key: "slow", title: "Slow to load", detail: `The page took ${(ms / 1000).toFixed(1)} seconds to arrive, before pictures and scripts. Many visitors leave after 3.` });
  if (report.kb > 1500) problems.push({ key: "heavy", title: "Heavy page", detail: `The page itself is ${report.kb} KB before pictures, which is slow on phones.` });
  if (!report.mobileReady) problems.push({ key: "mobile", title: "Not set up for phones", detail: "There's no mobile viewport, so phones may show a shrunken desktop page." });
  if (!report.booking) problems.push({ key: "booking", title: "No online booking", detail: "Visitors can't book a time on the site; they have to call or write." });
  if (!report.contactForm && !report.clickToCall) problems.push({ key: "contact", title: "Hard to get in touch", detail: "No contact form or tap-to-call number was found." });
  if (!report.description) problems.push({ key: "seo", title: "No search description", detail: "Google has no summary to show under the site's name." });
  if (report.images > 3 && report.imagesWithoutAlt / report.images > 0.5) problems.push({ key: "alt", title: "Pictures without descriptions", detail: `${report.imagesWithoutAlt} of ${report.images} pictures have no description for screen readers and search.` });
  report.problems = problems;
  return { report, page };
}
