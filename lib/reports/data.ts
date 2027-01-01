import "server-only";
import { supabase } from "@/lib/supabase";
import { chargesIn, listCosts } from "@/lib/crm/costs";
import { leadsAdded, listLeads, stageMoves, startOfDay } from "@/lib/crm/db";
import { listSequences, listTemplates } from "@/lib/crm/email";
import { listPeople, listPayouts, type Person } from "@/lib/crm/people";
import { listSales, peopleMoney, type SaleSummary } from "@/lib/crm/sales";
import { CHANNELS, OPEN_STAGES, SOURCES, STREAMS, todayHere, type Lead } from "@/lib/crm/schema";
import { costCategoryLabel } from "@/lib/schemas/costs";
import { funnel, type FunnelLead } from "./funnel";
import { bucketKey, buckets, inSpan, type ReportRange, type Span } from "./range";

/**
 * What each report shows, worked out on the server from the CRM. Every function
 * takes the report's dates and hands back plain rows, ready for the page.
 */

const db = supabase;

function must<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data as T;
}

const sum = <T>(list: T[], pick: (item: T) => number) => list.reduce((total, item) => total + pick(item), 0);
const rate = (part: number, whole: number) => (whole ? part / whole : null);
/** The day a moment fell on, on your clock. */
const hereDay = (iso: string) => todayHere(new Date(iso));

const widen = (range: ReportRange): Span => ({ from: range.compare && range.before.from < range.from ? range.before.from : range.from, to: range.to });

/** Payments marked paid between two days, in cents. */
async function paidPayments(span: Span) {
  const rows = must(await db().from("crm_payments").select("id,lead_id,sale_id,amount_usd,paid_on").eq("status", "paid").gte("paid_on", span.from).lte("paid_on", span.to).limit(5000)) as {
    id: number;
    lead_id: number;
    sale_id: number | null;
    amount_usd: number;
    paid_on: string;
  }[];
  return rows.map((r) => ({ ...r, amount: r.amount_usd * 100 }));
}

/* ---------------------------------------------------------------- Money */

export type MoneyTotals = {
  count: number;
  sold: number;
  received: number;
  fees: number;
  taxes: number;
  saleCosts: number;
  work: number;
  net: number;
  commissions: number;
  yours: number;
  business: number;
  /** Your share after business costs: what you really keep. */
  kept: number;
  margin: number | null;
};

export async function moneyReport(range: ReportRange) {
  const span = widen(range);
  const [sales, costs, payments] = await Promise.all([listSales(), listCosts(), paidPayments(span)]);
  const charges = chargesIn(costs, span, range.today);

  const totals = (s: Span): MoneyTotals => {
    const list = sales.filter((sale) => inSpan(sale.closed_on, s));
    const yours = sum(list, (x) => x.money.yours);
    const business = sum(
      charges.filter((c) => inSpan(c.day, s)),
      (c) => c.amount,
    );
    const sold = sum(list, (x) => x.price_cents);
    return {
      count: list.length,
      sold,
      received: sum(
        payments.filter((p) => inSpan(p.paid_on, s)),
        (p) => p.amount,
      ),
      fees: sum(list, (x) => x.money.fees),
      taxes: sum(list, (x) => x.money.taxes),
      saleCosts: sum(list, (x) => x.money.costs),
      work: sum(list, (x) => x.money.workTotal),
      net: sum(list, (x) => x.money.net),
      commissions: sum(list, (x) => x.money.commissionTotal),
      yours,
      business,
      kept: yours - business,
      margin: rate(yours, sold),
    };
  };

  const inRange = sales.filter((s) => inSpan(s.closed_on, range));
  const chart = buckets(range, range.step).map((b) => {
    const here = inRange.filter((s) => bucketKey(s.closed_on, range.step) === b.key);
    const costsHere = charges.filter((c) => inSpan(c.day, range) && bucketKey(c.day, range.step) === b.key);
    return { label: b.short, sold: sum(here, (s) => s.price_cents), net: sum(here, (s) => s.money.net), kept: sum(here, (s) => s.money.yours) - sum(costsHere, (c) => c.amount) };
  });

  const byPackage = new Map<string, SaleSummary[]>();
  for (const s of inRange) byPackage.set(s.package || "No package", [...(byPackage.get(s.package || "No package") ?? []), s]);
  const packages = [...byPackage]
    .map(([name, list]) => {
      const sold = sum(list, (s) => s.price_cents);
      const yours = sum(list, (s) => s.money.yours);
      return { package: name, sales: list.length, sold, net: sum(list, (s) => s.money.net), yours, margin: rate(yours, sold) };
    })
    .sort((a, b) => b.yours - a.yours);

  const byCategory = new Map<string, number>();
  for (const c of charges.filter((c) => inSpan(c.day, range))) byCategory.set(c.cost.category, (byCategory.get(c.cost.category) ?? 0) + c.amount);
  const costRows = [...byCategory].map(([category, amount]) => ({ kind: costCategoryLabel(category), amount })).sort((a, b) => b.amount - a.amount);

  const saleRows = inRange
    .sort((a, b) => b.closed_on.localeCompare(a.closed_on))
    .map((s) => ({
      sale: s.title,
      client: s.lead_name,
      closed_on: s.closed_on,
      sold: s.price_cents,
      net: s.money.net,
      yours: s.money.yours,
      margin: s.price_cents ? s.money.yours / s.price_cents : null,
      href: `/admin/crm/sales/${s.id}`,
    }));

  return { now: totals(range), before: totals(range.before), chart, packages, costRows, saleRows };
}

/* --------------------------------------------------------------- Funnel */

export type FunnelFilters = { stream: string; person: string };

const wonAt = (lead: Lead, moves: { stage: string; at: string }[]) => (lead.stage === "won" ? ([...moves].reverse().find((m) => m.stage === "won")?.at ?? lead.stage_changed_at) : null);

export async function funnelReport(range: ReportRange, filters: FunnelFilters) {
  const [leads, earlier, people] = await Promise.all([leadsAdded(range), range.compare ? leadsAdded(range.before) : Promise.resolve([] as Lead[]), listPeople()]);
  const moves = await stageMoves([...leads, ...earlier].map((l) => l.id));
  const asFunnel = (l: Lead): FunnelLead => {
    const history = moves.get(l.id) ?? [];
    return { stage: l.stage, history: history.map((m) => m.stage), created_at: l.created_at, won_at: wonAt(l, history) };
  };
  const byStream = (l: Lead, stream = filters.stream) => !stream || l.stream === stream;
  const byPerson = (l: Lead, person = filters.person) => !person || (person === "me" ? l.assigned_to == null : String(l.assigned_to) === person);
  const picked = leads.filter((l) => byStream(l) && byPerson(l));

  const salespeople = people.filter((p) => p.role === "salesperson");
  const row = (label: string, list: Lead[], href?: string) => {
    const f = funnel(list.map(asFunnel));
    return {
      label,
      leads: f.total,
      calls: f.steps[3].reached,
      proposals: f.steps[4].reached,
      won: f.won,
      lost: f.lost,
      winRate: f.winRate,
      days: f.avgDaysToWin,
      href: href ?? null,
    };
  };
  const streams = STREAMS.map(([key, label]) =>
    row(
      label,
      leads.filter((l) => l.stream === key && byPerson(l)),
      `/admin/crm/streams/${key}`,
    ),
  );
  const sellers = [
    row(
      "You",
      leads.filter((l) => l.assigned_to == null && byStream(l)),
    ),
    ...salespeople.map((p) =>
      row(
        p.name,
        leads.filter((l) => l.assigned_to === p.id && byStream(l)),
        `/admin/crm/people/${p.id}`,
      ),
    ),
  ];

  const reasons = new Map<string, number>();
  for (const l of picked.filter((l) => l.stage === "lost")) {
    const why = l.lost_reason.trim() || "No reason written";
    reasons.set(why, (reasons.get(why) ?? 0) + 1);
  }

  return {
    now: funnel(picked.map(asFunnel)),
    before: funnel(earlier.filter((l) => byStream(l) && byPerson(l)).map(asFunnel)),
    streams,
    sellers,
    lostReasons: [...reasons].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count),
    salespeople,
  };
}

/* -------------------------------------------------------------- Sources */

type SourceRow = { label: string; leads: number; won: number; winRate: number | null; sales: number; sold: number; net: number; yours: number; href: string | null };

export async function sourcesReport(range: ReportRange) {
  const [added, earlier, sales, all, people] = await Promise.all([
    leadsAdded(range),
    range.compare ? leadsAdded(range.before) : Promise.resolve([] as Lead[]),
    listSales(),
    listLeads({}, 5000),
    listPeople(),
  ]);
  const leadOf = new Map(all.map((l) => [l.id, l]));
  const closed = sales.filter((s) => inSpan(s.closed_on, range));
  const closedBefore = sales.filter((s) => inSpan(s.closed_on, range.before));

  const group = (entries: [key: string, label: string, href: string | null][], keyOf: (lead: Lead) => string | null): SourceRow[] =>
    entries
      .map(([key, label, href]) => {
        const here = added.filter((l) => keyOf(l) === key);
        const sold = closed.filter((s) => {
          const lead = leadOf.get(s.lead_id);
          return lead ? keyOf(lead) === key : false;
        });
        const won = here.filter((l) => l.stage === "won").length;
        return {
          label,
          leads: here.length,
          won,
          winRate: rate(won, here.length),
          sales: sold.length,
          sold: sum(sold, (s) => s.price_cents),
          net: sum(sold, (s) => s.money.net),
          yours: sum(sold, (s) => s.money.yours),
          href,
        };
      })
      .filter((r) => r.leads || r.sales);

  const partners = people.filter((p) => p.role === "partner" || p.role === "platform");
  const totals = (list: Lead[], sold: SaleSummary[]) => ({
    leads: list.length,
    won: list.filter((l) => l.stage === "won").length,
    sold: sum(sold, (s) => s.price_cents),
    net: sum(sold, (s) => s.money.net),
  });

  return {
    now: totals(added, closed),
    before: totals(earlier, closedBefore),
    streams: group(
      STREAMS.map(([key, label]) => [key, label, `/admin/crm/streams/${key}`]),
      (l) => l.stream,
    ),
    sources: group(
      SOURCES.map(([key, label]) => [key, label, `/admin/crm/leads?source=${key}`]),
      (l) => l.source,
    ),
    partners: group(
      partners.map((p) => [String(p.id), p.name, `/admin/crm/people/${p.id}`]),
      (l) => (l.brought_by == null ? null : String(l.brought_by)),
    ),
  };
}

/* ------------------------------------------------------------- Outreach */

export async function outreachReport(range: ReportRange) {
  const span = widen(range);
  const next = new Date(Date.parse(`${range.to}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  const at = startOfDay;
  const [counts, out, replies, enrollments, sequences, templates] = await Promise.all([
    db().from("crm_outreach").select("day,channel,sent").gte("day", span.from).lte("day", span.to).limit(10000),
    db().from("crm_emails").select("id,lead_id,origin,template_id,sent_at").eq("direction", "out").not("sent_at", "is", null).gte("sent_at", at(span.from)).lt("sent_at", at(next)).limit(10000),
    // Replies can come after the dates, to mail sent inside them.
    db().from("crm_emails").select("id,lead_id,created_at").eq("direction", "in").not("lead_id", "is", null).gte("created_at", at(span.from)).limit(10000),
    db().from("crm_enrollments").select("id,lead_id,sequence_id,status,stop_reason,started_at").gte("started_at", at(range.from)).lt("started_at", at(next)).limit(5000),
    listSequences(),
    listTemplates(),
  ]);
  const sent = must(counts) as { day: string; channel: string; sent: number }[];
  const mails = must(out) as { id: number; lead_id: number | null; origin: string; template_id: number | null; sent_at: string }[];
  const answers = must(replies) as { id: number; lead_id: number; created_at: string }[];
  const started = must(enrollments) as { id: number; lead_id: number; sequence_id: number; status: string; stop_reason: string; started_at: string }[];

  const dayOf = hereDay;
  const totals = (s: Span) => {
    const emailed = new Set(mails.filter((m) => inSpan(dayOf(m.sent_at), s) && m.lead_id).map((m) => m.lead_id));
    const answered = new Set(answers.filter((a) => inSpan(dayOf(a.created_at), s) && emailed.has(a.lead_id)).map((a) => a.lead_id));
    return {
      messages: sum(
        sent.filter((r) => inSpan(r.day, s)),
        (r) => r.sent,
      ),
      emails: mails.filter((m) => inSpan(dayOf(m.sent_at), s)).length,
      emailed: emailed.size,
      replied: answered.size,
      replyRate: rate(answered.size, emailed.size),
    };
  };

  const inRange = sent.filter((r) => inSpan(r.day, range));
  const chart: Record<string, string | number>[] = buckets(range, range.step).map((b) => ({
    label: b.short,
    ...Object.fromEntries(
      CHANNELS.map(([key]) => [
        key,
        sum(
          inRange.filter((r) => r.channel === key && bucketKey(r.day, range.step) === b.key),
          (r) => r.sent,
        ),
      ]),
    ),
  }));
  const channels = CHANNELS.map(([key, label]) => ({
    channel: label,
    sent: sum(
      inRange.filter((r) => r.channel === key),
      (r) => r.sent,
    ),
  })).filter((c) => c.sent > 0);

  const sequenceRows = sequences
    .map((seq) => {
      const here = started.filter((e) => e.sequence_id === seq.id);
      const replied = here.filter((e) => e.stop_reason.startsWith("They replied")).length;
      return {
        sequence: seq.name,
        started: here.length,
        replied,
        booked: here.filter((e) => e.stop_reason === "Booked a call").length,
        running: here.filter((e) => e.status === "active").length,
        replyRate: rate(replied, here.length),
        href: `/admin/crm/sequences`,
      };
    })
    .filter((r) => r.started > 0)
    .sort((a, b) => b.started - a.started);

  // A reply counts for the last template that lead was sent before it answered.
  const templated = mails.filter((m) => m.template_id && m.lead_id && inSpan(dayOf(m.sent_at), range));
  const credited = new Set<number>();
  for (const a of answers) {
    const last = templated.filter((m) => m.lead_id === a.lead_id && m.sent_at < a.created_at).sort((x, y) => y.sent_at.localeCompare(x.sent_at))[0];
    if (last) credited.add(last.id);
  }
  const templateRows = templates
    .map((t) => {
      const here = templated.filter((m) => m.template_id === t.id);
      const replied = here.filter((m) => credited.has(m.id)).length;
      return { template: t.name, sent: here.length, replied, replyRate: rate(replied, here.length), href: `/admin/crm/templates/${t.id}` };
    })
    .filter((r) => r.sent > 0)
    .sort((a, b) => b.sent - a.sent);

  return { now: totals(range), before: totals(range.before), chart, channels, sequenceRows, templateRows };
}

/** What the lead finder did in the dates: its searches by term, and how far the leads it added have gone. */
export async function finderReport(range: ReportRange) {
  const next = new Date(Date.parse(`${range.to}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  const [searches, added] = await Promise.all([
    db().from("crm_finder_searches").select("what,place,pages,found,with_site").gte("searched_at", startOfDay(range.from)).lt("searched_at", startOfDay(next)).limit(5000),
    leadsAdded(range),
  ]);
  const found = added.filter((l) => l.source === "finder");
  const byTerm = new Map<string, { search: string; searches: number; found: number; withSite: number }>();
  for (const r of must(searches) as { what: string; place: string; pages: number; found: number; with_site: number }[]) {
    const key = `${r.what} in ${r.place}`.toLowerCase();
    const row = byTerm.get(key) ?? { search: `${r.what} in ${r.place}`, searches: 0, found: 0, withSite: 0 };
    row.searches += r.pages;
    row.found += r.found;
    row.withSite += r.with_site;
    byTerm.set(key, row);
  }
  const rows = [...byTerm.values()].sort((a, b) => b.found - a.found);
  return {
    rows,
    total: { search: "Total", searches: sum(rows, (r) => r.searches), found: sum(rows, (r) => r.found), withSite: sum(rows, (r) => r.withSite) },
    added: found.length,
    replied: found.filter((l) => ["replied", "call_booked", "proposal_sent", "won"].includes(l.stage)).length,
  };
}

/* --------------------------------------------------------------- People */

export async function peopleReport(range: ReportRange) {
  const [people, sales, payouts, leads, money] = await Promise.all([listPeople(), listSales(), listPayouts(), listLeads({}, 5000), peopleMoney()]);
  const closed = (s: Span) => sales.filter((sale) => inSpan(sale.closed_on, s));
  const sharesIn = (s: Span) => closed(s).flatMap((sale) => sale.shares.map((share) => ({ ...share, sale })));
  const deliveredIn = (s: Span) => sales.flatMap((sale) => sale.shares).filter((share) => share.part === "work" && inSpan(share.delivered_on, s));

  const totals = (s: Span) => ({
    earned: sum(sharesIn(s), (x) => x.amount),
    paid: sum(
      payouts.filter((p) => inSpan(p.paid_on, s)),
      (p) => p.amount_cents,
    ),
    delivered: deliveredIn(s).length,
  });

  const shares = sharesIn(range);
  const delivered = deliveredIn(range);
  const added = leads.filter((l) => inSpan(hereDay(l.created_at), range));
  const earnerRows = people
    .filter((p): p is Person & { role: "partner" | "salesperson" | "developer" } => p.role !== "platform")
    .map((p) => {
      const mine = shares.filter((x) => x.person_id === p.id);
      return {
        name: p.name,
        role: p.role === "partner" ? "Partner" : p.role === "salesperson" ? "Salesperson" : "Developer or helper",
        leads: added.filter((l) => l.brought_by === p.id || l.assigned_to === p.id).length,
        brought: mine.filter((x) => x.part === "brought").length,
        closed: mine.filter((x) => x.part === "closed").length,
        delivered: delivered.filter((x) => x.person_id === p.id).length,
        earned: sum(mine, (x) => x.amount),
        paid: sum(
          payouts.filter((x) => x.person_id === p.id && inSpan(x.paid_on, range)),
          (x) => x.amount_cents,
        ),
        toPay: money.get(p.id)?.balance.toPay ?? 0,
        href: `/admin/crm/people/${p.id}`,
      };
    })
    .filter((r) => r.leads || r.brought || r.closed || r.delivered || r.earned || r.paid || r.toPay)
    .sort((a, b) => b.earned - a.earned);

  const leadOf = new Map(leads.map((l) => [l.id, l]));
  const platformRows = people
    .filter((p) => p.role === "platform")
    .map((p) => {
      const viaPlatform = closed(range).filter((s) => (leadOf.get(s.lead_id)?.brought_by ?? null) === p.id);
      return {
        name: p.name,
        sales: viaPlatform.length,
        sold: sum(viaPlatform, (s) => s.price_cents),
        fees: sum(viaPlatform, (s) =>
          sum(
            s.money.lines.filter((l) => l.kind === "platform_fee"),
            (l) => l.amount,
          ),
        ),
        href: `/admin/crm/people/${p.id}`,
      };
    })
    .filter((r) => r.sales > 0);

  return { now: totals(range), before: totals(range.before), owedNow: sum([...money.values()], (m) => m.balance.toPay), earnerRows, platformRows };
}

/* ------------------------------------------------------------- Overview */

/** This month's money, and the same days last month, for the Overview. */
export async function monthMoney(range: ReportRange) {
  const [sales, costs] = await Promise.all([listSales(), listCosts()]);
  const charges = chargesIn(costs, { from: range.before.from, to: range.to }, range.today);
  const at = (s: Span) => {
    const list = sales.filter((x) => inSpan(x.closed_on, s));
    const yours = sum(list, (x) => x.money.yours);
    return {
      count: list.length,
      sold: sum(list, (x) => x.price_cents),
      net: sum(list, (x) => x.money.net),
      kept:
        yours -
        sum(
          charges.filter((c) => inSpan(c.day, s)),
          (c) => c.amount,
        ),
    };
  };
  return { now: at(range), before: at(range.before), toCollect: sum(sales, (s) => s.owed_cents), owing: sales.filter((s) => s.owed_cents > 0).length };
}

/* -------------------------------------------------------- Lead streams */

export async function streamReport(range: ReportRange, stream: string) {
  const [added, earlier, all, sales, people] = await Promise.all([
    leadsAdded(range),
    range.compare ? leadsAdded(range.before) : Promise.resolve([] as Lead[]),
    listLeads({ stream }, 5000),
    listSales(),
    listPeople(),
  ]);
  const mine = new Set(all.map((l) => l.id));
  const here = added.filter((l) => l.stream === stream);
  const before = earlier.filter((l) => l.stream === stream);
  const closed = (s: Span) => sales.filter((sale) => mine.has(sale.lead_id) && inSpan(sale.closed_on, s));
  const open = all.filter((l) => (OPEN_STAGES as string[]).includes(l.stage)).sort((a, b) => (a.next_step_on ?? "9999").localeCompare(b.next_step_on ?? "9999"));

  const totals = (list: Lead[], sold: SaleSummary[]) => ({ leads: list.length, won: list.filter((l) => l.stage === "won").length, sold: sum(sold, (s) => s.price_cents), sales: sold.length });
  const bySource = SOURCES.map(([key, label]) => ({ key, label, value: here.filter((l) => l.source === key).length, href: `/admin/crm/leads?stream=${stream}&source=${key}` })).filter(
    (r) => r.value > 0,
  );
  const byPartner = people
    .filter((p) => p.role === "partner" || p.role === "platform")
    .map((p) => ({
      key: String(p.id),
      label: p.name,
      value: here.filter((l) => l.brought_by === p.id).length,
      note: p.role === "platform" ? "Platform" : "Partner",
      href: `/admin/crm/people/${p.id}`,
    }))
    .filter((r) => r.value > 0)
    .sort((a, b) => b.value - a.value);

  return {
    now: totals(here, closed(range)),
    before: totals(before, closed(range.before)),
    openCount: open.length,
    openValue: sum(open, (l) => l.value_usd * 100),
    open: open.slice(0, 12),
    bySource,
    byPartner,
  };
}
