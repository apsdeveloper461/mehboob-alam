import "server-only";
import { supabase } from "@/lib/supabase";
import { siteScore } from "./after-sale";
import { addActivities, createLead, getLead } from "./db";
import { enroll, getFlag, setFlag } from "./email";
import { FIELD_MASK, botWall, findEmails, contactLinks, googleError, placesFrom, regionOf, searchBody, siteKey, siteName, sitePhone, type FoundPlace } from "./finder-parse";
import { checkSiteWithPage, fetchPage } from "./site-check";
import { ZONE_OFFSET, todayHere } from "./schema";

/**
 * The lead finder: searches Google Maps for businesses of a kind in a place,
 * reads each one's own website for an email and a score, and adds the ones
 * you pick as leads. Google's terms allow keeping only the place ID, so a
 * saved lead's name, email and phone all come from the business's website.
 */

const db = supabase;
function must<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data as T;
}

export const finderReady = () => Boolean(process.env.GOOGLE_PLACES_API_KEY);

/** Google gives 1,000 of these searches free each month; this keeps inside that unless you raise it. */
export const FREE_PAGES = 1000;

export async function monthlyLimit(): Promise<number> {
  const value = Number(await getFlag("finder_limit"));
  return Number.isInteger(value) && value > 0 ? value : FREE_PAGES;
}

export async function setMonthlyLimit(limit: number) {
  await setFlag("finder_limit", limit);
}

const monthStart = () => `${todayHere().slice(0, 7)}-01T00:00:00${ZONE_OFFSET}`;

/** Pages asked of Google since the 1st of this month. */
export async function pagesThisMonth(): Promise<number> {
  const rows = must(await db().from("crm_finder_searches").select("pages").gte("searched_at", monthStart()).limit(5000)) as { pages: number }[];
  return rows.reduce((sum, r) => sum + r.pages, 0);
}

export type FinderSearch = { id: number; what: string; place: string; region: string; pages: number; found: number; with_site: number; searched_at: string };

/** This month so far: pages asked of Google, businesses found, and how many became leads. */
export async function finderMonth(): Promise<{ pages: number; found: number; withSite: number; added: number }> {
  const [searches, leads] = await Promise.all([
    db().from("crm_finder_searches").select("pages,found,with_site").gte("searched_at", monthStart()).limit(5000),
    db().from("crm_leads").select("id", { count: "exact", head: true }).eq("source", "finder").gte("created_at", monthStart()),
  ]);
  const rows = must(searches) as { pages: number; found: number; with_site: number }[];
  if (leads.error) throw new Error(leads.error.message);
  return {
    pages: rows.reduce((s, r) => s + r.pages, 0),
    found: rows.reduce((s, r) => s + r.found, 0),
    withSite: rows.reduce((s, r) => s + r.with_site, 0),
    added: leads.count ?? 0,
  };
}

export async function recentSearches(limit = 8): Promise<FinderSearch[]> {
  return must(await db().from("crm_finder_searches").select("*").order("searched_at", { ascending: false }).limit(limit)) as FinderSearch[];
}

/** A business on the results page, and whether the CRM already has it. */
export type FinderRow = FoundPlace & { leadId: number | null };

export type FinderPage = { searchId: number; rows: FinderRow[]; hidden: number; nextPageToken: string; used: number; limit: number };

export async function searchPlaces(input: { what: string; place: string; region: string; pageToken?: string; searchId?: number }): Promise<FinderPage> {
  const key = process.env.GOOGLE_PLACES_API_KEY;
  if (!key) throw new Error("Add the Google key first (npm run admin:finder).");
  const [limit, used] = await Promise.all([monthlyLimit(), pagesThisMonth()]);
  if (used >= limit) throw new Error(`This month's ${limit.toLocaleString("en-US")} searches are used. Change the limit beside the search button, or wait for the 1st.`);

  let previous: FinderSearch | null = null;
  if (input.searchId) {
    previous = must(await db().from("crm_finder_searches").select("*").eq("id", input.searchId).maybeSingle()) as FinderSearch | null;
    if (!previous) throw new Error("That search has gone. Search again.");
    if (previous.pages >= 3) throw new Error("Google gives at most 60 results for one search. Try a nearby place or another word.");
  }

  const response = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": FIELD_MASK },
    body: JSON.stringify(searchBody(input)),
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  }).catch(() => null);
  if (!response) throw new Error("Google didn't answer. Try again.");
  if (!response.ok) throw new Error(googleError(response.status, await response.json().catch(() => null)));
  const { places, nextPageToken } = placesFrom(await response.json());

  const withSite = places.filter((p) => p.website).length;
  let searchId: number;
  if (previous) {
    searchId = previous.id;
    must(
      await db()
        .from("crm_finder_searches")
        .update({ pages: previous.pages + 1, found: Math.min(60, previous.found + places.length), with_site: Math.min(60, previous.with_site + withSite) })
        .eq("id", previous.id)
        .select("id"),
    );
  } else {
    const row = must(
      await db().from("crm_finder_searches").insert({ what: input.what, place: input.place, region: input.region, pages: 1, found: places.length, with_site: withSite }).select("id").single(),
    ) as { id: number };
    searchId = row.id;
  }

  const { rows, hidden } = await markKnown(places);
  return { searchId, rows, hidden, nextPageToken, used: used + 1, limit };
}

/** Marks businesses already in the CRM (by place or website) and leaves out the ones you said no to. */
async function markKnown(places: FoundPlace[]): Promise<{ rows: FinderRow[]; hidden: number }> {
  if (!places.length) return { rows: [], hidden: 0 };
  const ids = places.map((p) => p.placeId);
  const [byPlace, skips, links] = await Promise.all([
    db().from("crm_leads").select("id,place_id").in("place_id", ids),
    db().from("crm_finder_skips").select("place_id").in("place_id", ids),
    db().from("crm_leads").select("id,link").neq("link", "").limit(10000),
  ]);
  const leadByPlace = new Map((must(byPlace) as { id: number; place_id: string }[]).map((r) => [r.place_id, r.id]));
  const skipped = new Set((must(skips) as { place_id: string }[]).map((r) => r.place_id));
  const leadBySite = new Map<string, number>();
  for (const r of must(links) as { id: number; link: string }[]) {
    const key = siteKey(r.link);
    if (key) leadBySite.set(key, r.id);
  }
  const rows = places.filter((p) => !skipped.has(p.placeId)).map((p) => ({ ...p, leadId: leadByPlace.get(p.placeId) ?? (p.website ? (leadBySite.get(siteKey(p.website)) ?? null) : null) }));
  return { rows, hidden: places.length - rows.length };
}

/** What a business's own website says about it. This is all a saved lead keeps. */
export type SiteFindings = {
  ok: boolean;
  error?: string;
  /** The site turned the check away (a bot wall), so nothing is known about it. */
  blocked: boolean;
  link: string;
  business: string;
  emails: string[];
  phone: string;
  score: number | null;
  problems: { key: string; title: string; detail: string }[];
};

/** Reads the home page, then the contact or about page when the home page has no email or phone. */
export async function checkFoundSite(website: string): Promise<SiteFindings> {
  const { report, page } = await checkSiteWithPage(website);
  if (!page) return { ok: false, blocked: false, error: report.error, link: website, business: "", emails: [], phone: "", score: 0, problems: [] };
  const link = `${page.finalUrl.protocol}//${page.finalUrl.host}${page.finalUrl.pathname === "/" ? "" : page.finalUrl.pathname}`;
  if (botWall(page.html, page.status))
    return {
      ok: false,
      blocked: true,
      error: "The site turns automatic visits away, so it couldn't be read. Open it to look yourself.",
      link,
      business: "",
      emails: [],
      phone: "",
      score: null,
      problems: [],
    };
  const host = page.finalUrl.hostname;
  const emails = findEmails(page.html, host);
  let phone = sitePhone(page.html);
  if (!emails.length || !phone) {
    for (const next of contactLinks(page.html, page.finalUrl).slice(0, 2)) {
      try {
        const sub = await fetchPage(next, 8_000);
        for (const email of findEmails(sub.html, host)) if (!emails.includes(email)) emails.push(email);
        phone ||= sitePhone(sub.html);
        if (emails.length) break;
      } catch {
        // A contact page that won't load is skipped.
      }
    }
  }
  return {
    ok: true,
    blocked: false,
    link,
    business: siteName(page.html, host),
    emails: emails.slice(0, 5),
    phone,
    score: siteScore(report),
    problems: report.problems.slice(0, 5),
  };
}

export type FoundLead = { placeId: string; business: string; link: string; email: string; phone: string; score: number | null; problems: { title: string; detail: string }[] };

export type AddReport = { added: number; addedPlaceIds: string[]; duplicates: string[]; problems: string[]; started: number; notStarted: string[] };

/** Adds the businesses you picked. Repeats (same place, email or website) are skipped. */
export async function addFoundLeads(input: { leads: FoundLead[]; what: string; place: string; region: string; sequenceId: number | null }): Promise<AddReport> {
  const region = regionOf(input.region);
  const ids = input.leads.map((l) => l.placeId);
  const [byPlace, existing] = await Promise.all([db().from("crm_leads").select("place_id").in("place_id", ids), db().from("crm_leads").select("email,link").limit(10000)]);
  const places = new Set((must(byPlace) as { place_id: string }[]).map((r) => r.place_id));
  const emails = new Set((must(existing) as { email: string; link: string }[]).map((r) => r.email.toLowerCase()).filter(Boolean));
  const sites = new Set((must(existing) as { email: string; link: string }[]).map((r) => siteKey(r.link)).filter(Boolean));

  const report: AddReport = { added: 0, addedPlaceIds: [], duplicates: [], problems: [], started: 0, notStarted: [] };
  for (const found of input.leads) {
    const email = found.email.toLowerCase();
    const site = siteKey(found.link);
    if (places.has(found.placeId) || (email && emails.has(email)) || (site && sites.has(site))) {
      report.duplicates.push(found.business);
      continue;
    }
    try {
      const id = await createLead(
        {
          name: found.business,
          business: found.business,
          kind: input.what.slice(0, 100),
          email,
          phone: found.phone,
          country: region?.[1] ?? "",
          time_zone: region?.[2] ?? "",
          link: found.link,
          source: "finder",
          stage: "new",
          next_step: email ? "" : "No email on their site. Call them or find one.",
          next_step_on: email ? "" : todayHere(),
        },
        {
          kind: "note",
          body: `Found with the lead finder: "${input.what} in ${input.place}". ${found.score === null ? "Its website turns automatic checks away." : `Website check ${found.score}/100.`}`,
        },
      );
      must(
        await db()
          .from("crm_leads")
          .update({ place_id: found.placeId, site_score: found.score, problems: found.problems.slice(0, 5) })
          .eq("id", id)
          .select("id"),
      );
      report.added += 1;
      report.addedPlaceIds.push(found.placeId);
      places.add(found.placeId);
      if (email) emails.add(email);
      if (site) sites.add(site);
      if (input.sequenceId && email) {
        try {
          const lead = await getLead(id);
          if (!lead) throw new Error("the lead couldn't be read back");
          await enroll(lead, input.sequenceId);
          report.started += 1;
        } catch (error) {
          report.notStarted.push(`${found.business}: ${error instanceof Error ? error.message : "couldn't start"}`);
          await addActivities([{ lead_id: id, kind: "note", body: "The sequence didn't start. Start it from the lead." }]);
        }
      }
    } catch (error) {
      report.problems.push(`${found.business}: ${error instanceof Error ? error.message : "couldn't be saved"}`);
    }
  }
  return report;
}

/** Hides a business from future searches. */
export async function skipPlace(placeId: string) {
  must(await db().from("crm_finder_skips").upsert({ place_id: placeId }, { onConflict: "place_id", ignoreDuplicates: true }).select("place_id"));
}
