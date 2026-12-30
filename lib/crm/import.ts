import "server-only";
import { supabase } from "@/lib/supabase";
import { createLead } from "./db";
import { leadSchema, SOURCE_KEYS, type LeadInput, type Source } from "./schema";

/**
 * CSV import for leads you collected yourself (a spreadsheet of clinics you
 * looked up, a LinkedIn export). Rows whose email or website is already in
 * the CRM are skipped, as are repeats inside the file.
 */

/** Reads CSV text: quoted fields, doubled quotes, commas, semicolons or tabs. */
export function parseCsv(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, "");
  const firstLine = clean.slice(0, clean.indexOf("\n") >>> 0);
  const sep = [",", ";", "\t"].map((s) => [s, firstLine.split(s).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (quoted) {
      if (c === '"' && clean[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && cell === "") quoted = true;
    else if (c === sep) {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && clean[i + 1] === "\n") i++;
      row.push(cell);
      if (row.some((v) => v.trim())) rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  row.push(cell);
  if (row.some((v) => v.trim())) rows.push(row);
  return rows;
}

/** Column names people use, mapped to lead fields. */
const HEADERS: Record<string, keyof LeadInput | "note"> = {
  name: "name",
  "full name": "name",
  "first name": "name",
  contact: "name",
  "contact name": "name",
  business: "business",
  company: "business",
  "company name": "business",
  organisation: "business",
  organization: "business",
  kind: "kind",
  type: "kind",
  industry: "kind",
  category: "kind",
  email: "email",
  "email address": "email",
  "e-mail": "email",
  phone: "phone",
  "phone number": "phone",
  mobile: "phone",
  whatsapp: "phone",
  country: "country",
  location: "country",
  link: "link",
  website: "link",
  url: "link",
  site: "link",
  linkedin: "link",
  "linkedin url": "link",
  "profile url": "link",
  source: "source",
  "time zone": "time_zone",
  timezone: "time_zone",
  opener: "opener",
  note: "note",
  notes: "note",
};

/** A website or profile reduced to host and path, so http/https/www and trailing slashes match. */
export function linkKey(link: string) {
  try {
    const url = new URL(/^https?:\/\//i.test(link) ? link : `https://${link}`);
    return `${url.hostname.replace(/^www\./, "").toLowerCase()}${url.pathname.replace(/\/+$/, "").toLowerCase()}`;
  } catch {
    return "";
  }
}

export type ImportReport = { added: number; duplicates: string[]; problems: string[]; total: number };

export async function importLeads(csv: string, defaults: { source: Source; kind: string }): Promise<ImportReport> {
  const rows = parseCsv(csv);
  if (rows.length < 2) throw new Error("The file needs a header row and at least one lead.");
  if (rows.length > 501) throw new Error("Import up to 500 leads at a time.");
  const header = rows[0].map((h) => HEADERS[h.trim().toLowerCase().replace(/[_-]+/g, " ")] ?? null);
  if (!header.includes("name") && !header.includes("business")) throw new Error("Add a column called name (or company).");
  const lastName = rows[0].findIndex((h) => /^last ?name$/i.test(h.trim()));

  const { data } = await supabase().from("crm_leads").select("email,link").limit(10000);
  const emails = new Set((data ?? []).map((r) => r.email.toLowerCase()).filter(Boolean));
  const links = new Set((data ?? []).map((r) => linkKey(r.link)).filter(Boolean));

  const report: ImportReport = { added: 0, duplicates: [], problems: [], total: rows.length - 1 };
  for (const [index, cells] of rows.slice(1).entries()) {
    const raw: Record<string, string> = {};
    header.forEach((field, i) => {
      const value = (cells[i] ?? "").trim();
      if (field && value && !raw[field]) raw[field] = value;
    });
    if (lastName >= 0 && cells[lastName]?.trim() && raw.name) raw.name = `${raw.name} ${cells[lastName].trim()}`;
    if (!raw.name) raw.name = raw.business ?? "";
    if (raw.link && !/^https?:\/\//i.test(raw.link)) raw.link = `https://${raw.link}`;
    const source = (SOURCE_KEYS as readonly string[]).includes(raw.source?.toLowerCase()) ? raw.source.toLowerCase() : defaults.source;
    const parsed = leadSchema.partial({ value_usd: true, stage: true, source: true, sole_trader: true }).safeParse({
      business: "",
      kind: defaults.kind,
      email: "",
      phone: "",
      country: "",
      link: "",
      package: "",
      lost_reason: "",
      next_step: "",
      next_step_on: "",
      time_zone: "",
      opener: "",
      ...raw,
      source,
      stage: "new",
    });
    const line = `Row ${index + 2}`;
    if (!parsed.success) {
      report.problems.push(`${line}: ${parsed.error.issues[0].message}`);
      continue;
    }
    const lead = parsed.data;
    const email = lead.email?.toLowerCase() ?? "";
    const key = lead.link ? linkKey(lead.link) : "";
    if ((email && emails.has(email)) || (key && links.has(key))) {
      report.duplicates.push(`${line}: ${lead.name}`);
      continue;
    }
    try {
      await createLead({ ...lead, email, name: lead.name! }, raw.note ? { kind: "note", body: raw.note.slice(0, 2000) } : { kind: "note", body: "Imported from a CSV file." });
      if (email) emails.add(email);
      if (key) links.add(key);
      report.added += 1;
    } catch (error) {
      report.problems.push(`${line}: ${error instanceof Error ? error.message : "couldn't be saved"}`);
    }
  }
  return report;
}
