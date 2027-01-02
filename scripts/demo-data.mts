/**
 * Demo data for the user manual's screenshots.
 *
 *   npm run demo:add      adds a small, clearly marked set of sample clients, people and money
 *   npm run demo:remove   deletes every demo row and checks none are left
 *   npm run demo:check    counts demo rows still in the database
 *
 * It writes to the real CRM, so everything it adds is marked twice: every name ends in
 * "(DEMO)" and every email address is at demo.example, a domain that can never receive mail.
 * Remove finds rows by that address, never by name alone, so it can't touch a real row.
 *
 * Invoice and receipt numbers are written as DEMO-2027-0001, so the counters for your real
 * INV- and PAY- numbers never move. If anything else moved them while the demo was in, remove
 * puts them back to the highest number still in use.
 *
 * Runs with the same settings as the site: node --env-file=.env.local scripts/demo-data.mts add
 */
import { createHash, randomUUID } from "node:crypto";
import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

export const DEMO_DOMAIN = "demo.example";
const MARK = " (DEMO)";
const STATE_KEY = "demo_data";
const MESSAGES = path.join(process.cwd(), ".data", "messages");

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) {
  console.error("SUPABASE_URL and SUPABASE_SECRET_KEY aren't set. Run it with --env-file=.env.local.");
  process.exit(1);
}
export const db = createClient(url, key, { auth: { persistSession: false } });

type Result<T> = { data: T | null; error: { message: string } | null };
function must<T>(result: Result<T>, what: string): T {
  if (result.error) throw new Error(`${what}: ${result.error.message}`);
  return result.data as T;
}

/* ------------------------------------------------------------------ Dates */

const DAY = 86_400_000;
const day = (offset: number) => new Date(Date.now() + offset * DAY).toISOString().slice(0, 10);
const at = (offset: number, hour = 10) => {
  const d = new Date(Date.now() + offset * DAY);
  d.setUTCHours(hour - 5, 0, 0, 0); // Hours in Pakistan time.
  return d.toISOString();
};
const year = new Date().getUTCFullYear();
let invoiceNo = 0;
let receiptNo = 0;
const nextInvoice = () => `DEMO-${year}-${String(++invoiceNo).padStart(4, "0")}`;
const nextReceipt = () => `DEMO-${year}-${String(++receiptNo).padStart(4, "0")}`;

const email = (name: string) => `${name.toLowerCase()}@${DEMO_DOMAIN}`;
const pct = (percent: number) => Math.round(percent * 100);
const percentRule = (percent: number, of: "price" | "net") => ({
  type: "percent",
  steps: [{ min_cents: 0, max_cents: null, percent_bp: pct(percent) }],
  condition_on: of,
  paid_on: of,
});
const fixedRule = (dollars: number) => ({ type: "fixed", amount_cents: dollars * 100 });

/* ------------------------------------------------------------------- Rows */

const PEOPLE = [
  { key: "hira", name: "Hira Qureshi", role: "partner", job_title: "Referral partner", rule: percentRule(10, "price"), note: "Sends clinics from her network." },
  { key: "omar", name: "Omar Sheikh", role: "salesperson", job_title: "Sales", rule: percentRule(8, "net"), note: "Works the LinkedIn leads." },
  { key: "bilal", name: "Bilal Ahmed", role: "developer", job_title: "Web developer", rule: fixedRule(600), note: "" },
  { key: "ayesha", name: "Ayesha Khan", role: "developer", job_title: "App developer", rule: fixedRule(250), note: "" },
  { key: "fiverr", name: "Fiverr", role: "platform", job_title: "", rule: fixedRule(0), note: "Takes 20% of each order.", fee_bp: 2000 },
] as const;

type PersonKey = (typeof PEOPLE)[number]["key"];

type LeadSeed = {
  key: string;
  name: string;
  business: string;
  source: string;
  stage: string;
  country: string;
  added: number;
  value?: number;
  package?: string;
  next_step?: string;
  next_step_on?: number;
  call_at?: number;
  brought_by?: PersonKey;
  assigned_to?: PersonKey;
  lost_reason?: string;
  site_score?: number;
  delivered_on?: number;
  portal_access?: boolean;
};

const LEADS: LeadSeed[] = [
  { key: "sara", name: "Sara Malik", business: "Bright Smile Dental", source: "website", stage: "new", country: "United Kingdom", added: 0, next_step: "Reply to her form", next_step_on: 0 },
  {
    key: "james",
    name: "James Carter",
    business: "Carter Physio",
    source: "linkedin",
    stage: "contacted",
    country: "United States",
    added: -6,
    next_step: "Follow up on LinkedIn",
    next_step_on: 0,
    assigned_to: "omar",
  },
  { key: "priya", name: "Priya Nair", business: "Nair Family Clinic", source: "calcom", stage: "call_booked", country: "United Kingdom", added: -3, call_at: 1 },
  {
    key: "tom",
    name: "Tom Becker",
    business: "Becker Vet Care",
    source: "referral",
    stage: "proposal_sent",
    country: "United States",
    added: -12,
    value: 1800,
    package: "Clinic website",
    brought_by: "hira",
    next_step: "Check the proposal was read",
    next_step_on: 1,
  },
  {
    key: "chris",
    name: "Chris Walker",
    business: "Walker Pharmacy",
    source: "email",
    stage: "replied",
    country: "United Kingdom",
    added: -9,
    next_step: "Book a call",
    next_step_on: -1,
    assigned_to: "omar",
  },
  { key: "emma", name: "Emma Lewis", business: "Lewis Eye Care", source: "finder", stage: "new", country: "United States", added: -1, site_score: 42 },
  { key: "ahmed", name: "Ahmed Raza", business: "Raza Health Centre", source: "website", stage: "lost", country: "United Arab Emirates", added: -30, lost_reason: "Chose a cheaper option" },
  {
    key: "lina",
    name: "Lina Haddad",
    business: "Haddad Skin Studio",
    source: "referral",
    stage: "won",
    country: "United Kingdom",
    added: -25,
    value: 2400,
    package: "Clinic website",
    brought_by: "hira",
    portal_access: true,
  },
  {
    key: "mark",
    name: "Mark Evans",
    business: "Evans Chiropractic",
    source: "fiverr",
    stage: "won",
    country: "United States",
    added: -40,
    value: 900,
    package: "Landing page",
    brought_by: "fiverr",
    delivered_on: -4,
  },
  {
    key: "nadia",
    name: "Nadia Rahman",
    business: "Rahman Dental Lab",
    source: "referral",
    stage: "won",
    country: "Canada",
    added: -14,
    value: 1500,
    package: "Clinic website",
    brought_by: "hira",
    assigned_to: "omar",
  },
  { key: "kate", name: "Kate Morgan", business: "Morgan Pilates", source: "upwork", stage: "won", country: "Australia", added: -35, value: 1200, package: "Booking app" },
];

const SCOPE = ["Five-page website with online booking", "Google Business profile set-up", "Basic search set-up (SEO)", "Two rounds of changes"];
const TERMS = "This is demo text for the user manual. Your real proposals use your own terms from Documents → Templates.";
const CONTRACT_BODY = [
  "# 1. The work",
  "I will build the website described above and hand it over when it is paid in full.",
  "# 2. Payment",
  "Half is paid before work starts and half on delivery. Invoices are due in 7 days.",
  "# 3. Changes",
  "Two rounds of changes are included. More changes are quoted first.",
  "# 4. Ownership",
  "The website and its content belong to the client once it is paid in full.",
  "This is demo text for the user manual.",
].join("\n\n");

async function state(): Promise<{ roles: string[]; counters: { invoice: unknown; payout: unknown } } | null> {
  const row = must(await db.from("crm_settings").select("value").eq("key", STATE_KEY).maybeSingle(), "read demo state") as { value: unknown } | null;
  return (row?.value as never) ?? null;
}

async function counters() {
  const [invoice, payout] = await Promise.all([db.from("crm_invoice_counters").select("year,last_no").order("year"), db.from("crm_payout_counters").select("year,last_no").order("year")]);
  return { invoice: must(invoice, "invoice counters"), payout: must(payout, "payout counters") };
}

/* -------------------------------------------------------------------- Add */

async function add() {
  if ((await count()).total > 0 || (await state())) throw new Error("Demo data is already in. Run demo:remove first.");

  // What we'll need to put back: role pay rules only for roles that had none, and the counters as they are now.
  const existingRoles = (must(await db.from("crm_role_rules").select("role"), "role rules") as { role: string }[]).map((r) => r.role);
  const roles = ["partner", "salesperson", "developer"].filter((r) => !existingRoles.includes(r));
  must(
    await db
      .from("crm_settings")
      .upsert({ key: STATE_KEY, value: { roles, counters: await counters(), added_at: new Date().toISOString() } })
      .select("key"),
    "save demo state",
  );

  if (roles.length) {
    const rules: Record<string, object> = { partner: percentRule(10, "price"), salesperson: percentRule(8, "net"), developer: fixedRule(0) };
    const owed: Record<string, string> = { partner: "as_client_pays", salesperson: "as_client_pays", developer: "on_delivery" };
    must(
      await db
        .from("crm_role_rules")
        .insert(roles.map((role) => ({ role, rule: rules[role], owed_when: owed[role] })))
        .select("role"),
      "pay rules",
    );
  }

  const method = must(
    await db
      .from("crm_payment_methods")
      .insert({
        name: `Wise${MARK}`,
        transaction_bp: 60,
        withdrawal_bp: 0,
        active: true,
        instructions: "Demo only. Your real payment instructions go under Settings → Business details.",
        pay_link: "",
      })
      .select("id")
      .single(),
    "payment method",
  ) as { id: number };

  const people = must(
    await db
      .from("crm_people")
      .insert(
        PEOPLE.map((p) => ({
          name: p.name + MARK,
          email: email(p.key),
          role: p.role,
          job_title: p.job_title,
          active: true,
          rule: p.rule,
          fee_bp: "fee_bp" in p ? p.fee_bp : null,
          note: p.note,
          portal_access: p.role !== "platform",
        })),
      )
      .select("id,email"),
    "people",
  ) as { id: number; email: string }[];
  const person = (k: PersonKey) => people.find((p) => p.email === email(k))!.id;

  const leads = must(
    await db
      .from("crm_leads")
      .insert(
        LEADS.map((l) => ({
          name: l.name + MARK,
          business: l.business,
          email: email(l.key),
          phone: "",
          country: l.country,
          link: `https://${l.business.toLowerCase().replace(/[^a-z]+/g, "")}.example`,
          source: l.source,
          stage: l.stage,
          package: l.package ?? "",
          value_usd: l.value ?? 0,
          lost_reason: l.lost_reason ?? "",
          next_step: l.next_step ?? "",
          next_step_on: l.next_step_on == null ? null : day(l.next_step_on),
          call_at: l.call_at == null ? null : at(l.call_at, 15),
          site_score: l.site_score ?? null,
          delivered_on: l.delivered_on == null ? null : day(l.delivered_on),
          brought_by: l.brought_by ? person(l.brought_by) : null,
          assigned_to: l.assigned_to ? person(l.assigned_to) : null,
          portal_access: l.portal_access ?? false,
          created_at: at(l.added, 9),
          stage_changed_at: at(Math.min(0, l.added + 2), 11),
          token: randomUUID(),
        })),
      )
      .select("id,email"),
    "leads",
  ) as { id: number; email: string }[];
  const lead = (k: string) => leads.find((l) => l.email === email(k))!.id;

  // Proposals: one still out, four accepted (each became a sale), one draft.
  const proposal = async (k: string, status: string, price: number, sentDay: number | null, extra: Record<string, unknown> = {}) =>
    (
      must(
        await db
          .from("crm_proposals")
          .insert({
            lead_id: lead(k),
            token: randomUUID(),
            package: LEADS.find((l) => l.key === k)?.package || "Clinic website",
            title: `Website for ${LEADS.find((l) => l.key === k)!.business}`,
            intro: "Thanks for the call. Here is what we agreed, with the price and the timeline.",
            scope: SCOPE,
            price_usd: price,
            timeline: "3 weeks",
            payment_plan: "half",
            valid_until: day((sentDay ?? 0) + 14),
            status,
            terms: TERMS,
            sent_at: sentDay == null ? null : at(sentDay, 12),
            created_at: at((sentDay ?? 0) - 1, 12),
            ...extra,
          })
          .select("id")
          .single(),
        `proposal ${k}`,
      ) as { id: number }
    ).id;

  const pTom = await proposal("tom", "sent", 1800, -3, { viewed_at: at(-2, 18) });
  const pLina = await proposal("lina", "accepted", 2400, -20, { viewed_at: at(-19), accepted_at: at(-18), accepted_name: "Lina Haddad" });
  const pMark = await proposal("mark", "accepted", 900, -38, { viewed_at: at(-38), accepted_at: at(-37), accepted_name: "Mark Evans" });
  const pNadia = await proposal("nadia", "accepted", 1500, -8, { viewed_at: at(-7), accepted_at: at(-6), accepted_name: "Nadia Rahman" });
  const pKate = await proposal("kate", "accepted", 1200, -33, { viewed_at: at(-33), accepted_at: at(-32), accepted_name: "Kate Morgan" });
  await proposal("chris", "draft", 1600, null);
  void pTom;

  // Contracts: three signed, one sent four days ago and not signed yet.
  const contract = async (k: string, proposalId: number, price: number, status: "signed" | "sent", sentDay: number) => {
    const l = LEADS.find((x) => x.key === k)!;
    const signed = status === "signed";
    const text = `${l.business}\n${SCOPE.join("\n")}\n${price}\n${CONTRACT_BODY}`;
    must(
      await db
        .from("crm_contracts")
        .insert({
          lead_id: lead(k),
          proposal_id: proposalId,
          token: randomUUID(),
          title: `Website for ${l.business}`,
          scope: SCOPE,
          price_usd: price,
          payment_plan: "half",
          timeline: "3 weeks",
          body: CONTRACT_BODY,
          status,
          owner_name: "Mehboob Alam",
          client_name: l.name,
          client_business: l.business,
          client_email: email(k),
          sent_at: at(sentDay, 12),
          viewed_at: at(sentDay, 16),
          signed_at: signed ? at(sentDay + 1, 10) : null,
          signer_name: signed ? l.name : "",
          signer_ip: signed ? "demo" : "",
          signer_agent: signed ? "demo" : "",
          fingerprint: signed ? createHash("sha256").update(text).digest("hex") : "",
          created_at: at(sentDay, 11),
        })
        .select("id"),
      `contract ${k}`,
    );
  };
  await contract("lina", pLina, 2400, "signed", -17);
  await contract("mark", pMark, 900, "signed", -37);
  await contract("nadia", pNadia, 1500, "sent", -4);
  await contract("kate", pKate, 1200, "signed", -31);

  // Sales, with what comes off each one and who gets a share.
  const sale = async (k: string, proposalId: number, price: number, closed: number, note = "") =>
    (
      must(
        await db
          .from("crm_sales")
          .insert({
            lead_id: lead(k),
            proposal_id: proposalId,
            title: `Website for ${LEADS.find((l) => l.key === k)!.business}`,
            package: LEADS.find((l) => l.key === k)!.package,
            price_cents: price * 100,
            closed_on: day(closed),
            payment_method_id: method.id,
            note,
          })
          .select("id")
          .single(),
        `sale ${k}`,
      ) as { id: number }
    ).id;
  const sLina = await sale("lina", pLina, 2400, -18);
  const sMark = await sale("mark", pMark, 900, -37, "Fiverr order");
  const sNadia = await sale("nadia", pNadia, 1500, -6);
  const sKate = await sale("kate", pKate, 1200, -32, "Upwork contract");

  must(
    await db
      .from("crm_sale_lines")
      .insert([
        { sale_id: sMark, kind: "platform_fee", label: `Fiverr${MARK} fee`, percent_bp: 2000, amount_cents: null, auto: true },
        { sale_id: sKate, kind: "platform_fee", label: "Upwork fee", percent_bp: 1000, amount_cents: null, auto: false },
        { sale_id: sLina, kind: "project_cost", label: "Premium theme", percent_bp: null, amount_cents: 6000, auto: false },
        ...[sLina, sMark, sNadia, sKate].map((id) => ({ sale_id: id, kind: "transaction_fee", label: `Wise${MARK} transaction fee`, percent_bp: 60, amount_cents: null, auto: true })),
      ])
      .select("id"),
    "sale lines",
  );

  must(
    await db
      .from("crm_sale_shares")
      .insert([
        { sale_id: sLina, person_id: person("hira"), part: "brought", rule: percentRule(10, "price"), owed_when: "as_client_pays", work: "", status: "todo" },
        { sale_id: sLina, person_id: person("bilal"), part: "work", rule: fixedRule(600), owed_when: "on_delivery", work: "Build the website", due_on: day(12), status: "in_progress" },
        {
          sale_id: sMark,
          person_id: person("ayesha"),
          part: "work",
          rule: fixedRule(250),
          owed_when: "on_delivery",
          work: "Landing page",
          due_on: day(-6),
          status: "delivered",
          delivered_on: day(-5),
        },
        { sale_id: sNadia, person_id: person("hira"), part: "brought", rule: percentRule(10, "price"), owed_when: "as_client_pays", work: "", status: "todo" },
        { sale_id: sNadia, person_id: person("omar"), part: "closed", rule: percentRule(8, "net"), owed_when: "as_client_pays", work: "", status: "todo" },
        { sale_id: sNadia, person_id: person("bilal"), part: "work", rule: fixedRule(500), owed_when: "on_delivery", work: "Build the website", due_on: day(20), status: "todo" },
        { sale_id: sKate, person_id: person("ayesha"), part: "work", rule: fixedRule(300), owed_when: "on_delivery", work: "Booking app, first release", due_on: day(-2), status: "in_progress" },
      ])
      .select("id"),
    "shares",
  );

  // Invoices: paid, due, late, one the client says they've paid, and one planned for later.
  const invoice = (k: string, saleId: number, proposalId: number, label: string, amount: number, status: string, issued: number | null, due: number, extra: Record<string, unknown> = {}) => ({
    lead_id: lead(k),
    sale_id: saleId,
    proposal_id: proposalId,
    label,
    amount_usd: amount,
    status,
    due_on: day(due),
    issued_on: issued == null ? null : day(issued),
    sent_at: issued == null ? null : at(issued, 12),
    invoice_no: status === "planned" ? null : nextInvoice(),
    token: randomUUID(),
    created_at: at(issued ?? 0, 11),
    ...extra,
  });
  must(
    await db
      .from("crm_payments")
      .insert([
        invoice("mark", sMark, pMark, "Landing page, first half", 450, "paid", -37, -30, { paid_on: day(-36), viewed_at: at(-37, 14) }),
        invoice("mark", sMark, pMark, "Landing page, second half", 450, "paid", -4, 3, { paid_on: day(-3), viewed_at: at(-4, 14) }),
        invoice("kate", sKate, pKate, "Booking app, first half", 600, "paid", -31, -24, { paid_on: day(-30), viewed_at: at(-31, 14) }),
        invoice("kate", sKate, pKate, "Booking app, second half", 600, "invoiced", -12, -5, { viewed_at: at(-11, 9) }),
        invoice("lina", sLina, pLina, "Website, first half", 1200, "paid", -16, -9, { paid_on: day(-14), viewed_at: at(-16, 15) }),
        invoice("lina", sLina, pLina, "Website, second half", 1200, "invoiced", -2, 5, { viewed_at: at(-1, 20), client_says_paid_at: at(0, 9) }),
        invoice("nadia", sNadia, pNadia, "Website, first half", 750, "planned", null, 7),
        invoice("nadia", sNadia, pNadia, "Website, second half", 750, "planned", null, 28),
      ])
      .select("id"),
    "invoices",
  );

  // One payout with a receipt: Ayesha's share of the delivered Fiverr order.
  must(
    await db
      .from("crm_payouts")
      .insert({
        person_id: person("ayesha"),
        amount_cents: 25000,
        paid_on: day(-2),
        method: `Wise${MARK}`,
        note: "Landing page for Evans Chiropractic",
        receipt_no: nextReceipt(),
        token: randomUUID(),
        owed_before_cents: 25000,
        owed_after_cents: 0,
        ahead_cents: 0,
        covers: [{ label: "Website for Evans Chiropractic", cents: 25000 }],
        sent_at: at(-2, 13),
      })
      .select("id"),
    "payout",
  );

  must(
    await db
      .from("crm_costs")
      .insert([
        { label: `Hosting${MARK}`, category: "subscriptions", amount_cents: 2000, repeats: "monthly", started_on: day(-90), note: "Demo row" },
        { label: `Design tool${MARK}`, category: "tools", amount_cents: 1500, repeats: "monthly", started_on: day(-60), note: "Demo row" },
        { label: `Search ads test${MARK}`, category: "ads", amount_cents: 5000, repeats: "once", started_on: day(-20), note: "Demo row" },
      ])
      .select("id"),
    "costs",
  );

  must(
    await db
      .from("crm_activities")
      .insert([
        { lead_id: lead("sara"), kind: "form", body: "Asked about a new website with online booking.", created_at: at(0, 9) },
        { lead_id: lead("tom"), kind: "call", body: "Intro call. Wants online booking and reminders.", created_at: at(-5, 15) },
        { lead_id: lead("tom"), kind: "proposal", body: "Proposal sent.", created_at: at(-3, 12) },
        { lead_id: lead("lina"), kind: "contract", body: "Contract signed by Lina Haddad.", created_at: at(-16, 10) },
        { lead_id: lead("lina"), kind: "payment", body: "First half paid.", created_at: at(-14, 11) },
        { lead_id: lead("chris"), kind: "email_in", body: "Replied: interested, asked for prices.", created_at: at(-2, 17) },
        { lead_id: lead("ahmed"), kind: "stage", stage: "lost", body: "Chose a cheaper option.", created_at: at(-20, 10) },
      ])
      .select("id"),
    "activities",
  );

  must(
    await db
      .from("crm_emails")
      .insert([
        {
          lead_id: lead("tom"),
          direction: "out",
          status: "draft",
          origin: "rule",
          to_email: email("tom"),
          from_email: "",
          reply_category: "",
          subject: "Any questions about the proposal?",
          body: "Hi Tom,\n\nJust checking the proposal reached you. Happy to go through it on a short call.\n\nMehboob",
          created_at: at(0, 8),
        },
        {
          lead_id: lead("chris"),
          direction: "out",
          status: "draft",
          origin: "reply",
          to_email: email("chris"),
          from_email: "",
          reply_category: "",
          subject: "Re: Website for Walker Pharmacy",
          body: "Hi Chris,\n\nThanks for getting back to me. Our clinic websites start at $1,200. Shall we find 20 minutes this week?\n\nMehboob",
          created_at: at(-1, 9),
        },
        {
          lead_id: lead("chris"),
          direction: "in",
          status: "received",
          origin: "reply",
          from_email: email("chris"),
          to_email: "",
          subject: "Re: Website for Walker Pharmacy",
          body: "Sounds interesting. What would it cost?",
          reply_category: "interested",
          created_at: at(-2, 17),
        },
      ])
      .select("id"),
    "emails",
  );

  must(
    await db
      .from("crm_project_links")
      .insert({ lead_id: lead("lina"), label: "Preview site", url: "https://preview.demo.example", added_by: person("bilal") })
      .select("id"),
    "project link",
  );

  // Two contact-form messages, kept in the local .data folder like every message on a local copy.
  await mkdir(path.join(MESSAGES, "new"), { recursive: true });
  await mkdir(path.join(MESSAGES, "read"), { recursive: true });
  const message = (id: string, name: string, service: string, text: string, offset: number, read: boolean) =>
    writeFile(
      path.join(MESSAGES, read ? "read" : "new", `demo-${id}.json`),
      JSON.stringify({ id: `demo-${id}`, receivedAt: at(offset, 11), name: name + MARK, email: email(id), phone: "", service, message: text, read }, null, 2),
    );
  await message("zara", "Zara Ali", "Clinic website", "We need a new website for our dental clinic with online booking. Could you send prices?", 0, false);
  await message("ben", "Ben Hughes", "App fixing", "Our booking app crashes on older phones. Can you take a look this week?", -3, true);

  const c = await count();
  console.log(`Added ${c.total} demo rows: ${JSON.stringify(c.parts)}`);
}

/* ----------------------------------------------------------------- Remove */

async function remove() {
  const saved = await state();
  const people = (must(await db.from("crm_people").select("id").ilike("email", `%@${DEMO_DOMAIN}`), "demo people") as { id: number }[]).map((p) => p.id);
  const leads = (must(await db.from("crm_leads").select("id").ilike("email", `%@${DEMO_DOMAIN}`), "demo leads") as { id: number }[]).map((l) => l.id);

  // Proof pictures attached to demo payouts or invoices go with them.
  await deleteProofs(await demoProofs(people, leads));
  if (people.length) must(await db.from("crm_payouts").delete().in("person_id", people).select("id"), "payouts");
  // Deleting a lead deletes its proposals, contracts, invoices, sales (with their lines and shares),
  // timeline, emails, jobs, sequences and project links with it.
  if (leads.length) must(await db.from("crm_leads").delete().in("id", leads).select("id"), "leads");
  if (people.length) {
    must(await db.from("crm_sale_shares").delete().in("person_id", people).select("id"), "shares");
    must(await db.from("crm_people").delete().in("id", people).select("id"), "people");
  }
  must(await db.from("crm_costs").delete().like("label", `%${MARK}`).select("id"), "costs");
  must(await db.from("crm_payment_methods").delete().like("name", `%${MARK}`).select("id"), "payment method");
  must(await db.from("portal_sessions").delete().ilike("email", `%@${DEMO_DOMAIN}`).select("id"), "portal sessions");
  must(await db.from("portal_links").delete().ilike("email", `%@${DEMO_DOMAIN}`).select("id"), "portal links");
  if (saved?.roles?.length) must(await db.from("crm_role_rules").delete().in("role", saved.roles).select("role"), "pay rules");

  for (const folder of ["new", "read"]) {
    const files = await readdir(path.join(MESSAGES, folder)).catch(() => [] as string[]);
    for (const file of files.filter((f) => f.startsWith("demo-"))) await rm(path.join(MESSAGES, folder, file));
  }

  // If anything numbered a demo invoice or receipt while it was in, set each counter back to the
  // highest number still in use, so your first real ones stay INV-…-0001 and PAY-…-0001.
  if (saved && JSON.stringify(saved.counters) !== JSON.stringify(await counters())) {
    await resetCounter("crm_invoice_counters", "crm_payments", "invoice_no");
    await resetCounter("crm_payout_counters", "crm_payouts", "receipt_no");
  }
  must(await db.from("crm_settings").delete().eq("key", STATE_KEY).select("key"), "demo state");

  const c = await count();
  if (c.total) throw new Error(`Demo rows are still there: ${JSON.stringify(c.parts)}`);
  console.log("Removed. No demo rows are left.");
}

/** The stored proof files on demo payouts and invoices. */
async function demoProofs(people: number[], leads: number[]) {
  const rows: { proof_path: string | null }[] = [];
  if (people.length) rows.push(...(must(await db.from("crm_payouts").select("proof_path").in("person_id", people).not("proof_path", "is", null), "payout proofs") as { proof_path: string | null }[]));
  if (leads.length) rows.push(...(must(await db.from("crm_payments").select("proof_path").in("lead_id", leads).not("proof_path", "is", null), "invoice proofs") as { proof_path: string | null }[]));
  return rows.map((r) => r.proof_path ?? "").filter((p) => p.startsWith("uploads/"));
}

/** Deletes them wherever they were uploaded: the live site, a preview (under preview/), or this computer's .data folder. */
async function deleteProofs(paths: string[]) {
  if (!paths.length) return;
  const { error } = await db.storage.from("site-uploads").remove(paths.flatMap((p) => [p, `preview/${p}`]));
  if (error) throw new Error(`The demo proof files weren't deleted: ${error.message}`);
  const root = path.join(process.cwd(), ".data");
  for (const p of paths) {
    const full = path.resolve(root, p);
    if (full.startsWith(root + path.sep)) await rm(full, { force: true });
  }
  console.log(`Deleted ${paths.length} demo proof file${paths.length === 1 ? "" : "s"}.`);
}

async function resetCounter(table: string, source: string, column: string) {
  const rows = must(await db.from(table).select("year,last_no"), table) as { year: number; last_no: number }[];
  for (const { year: y } of rows) {
    const used = (must(await db.from(source).select(column).like(column, `%-${y}-%`), source) as unknown as Record<string, string>[])
      .map((r) => Number(r[column].split("-").pop()))
      .filter(Number.isFinite);
    if (used.length)
      must(
        await db
          .from(table)
          .update({ last_no: Math.max(...used) })
          .eq("year", y)
          .select("year"),
        table,
      );
    else must(await db.from(table).delete().eq("year", y).select("year"), table);
  }
}

/* ------------------------------------------------------------------ Check */

export async function count() {
  const head = { count: "exact" as const, head: true };
  const [people, leads, costs, methods, links, sessions] = await Promise.all([
    db.from("crm_people").select("id", head).ilike("email", `%@${DEMO_DOMAIN}`),
    db.from("crm_leads").select("id", head).ilike("email", `%@${DEMO_DOMAIN}`),
    db.from("crm_costs").select("id", head).like("label", `%${MARK}`),
    db.from("crm_payment_methods").select("id", head).like("name", `%${MARK}`),
    db.from("portal_links").select("id", head).ilike("email", `%@${DEMO_DOMAIN}`),
    db.from("portal_sessions").select("id", head).ilike("email", `%@${DEMO_DOMAIN}`),
  ]);
  const [invoices, receipts] = await Promise.all([db.from("crm_payments").select("id", head).like("invoice_no", "DEMO-%"), db.from("crm_payouts").select("id", head).like("receipt_no", "DEMO-%")]);
  const messages = (await Promise.all(["new", "read"].map((f) => readdir(path.join(MESSAGES, f)).catch(() => [] as string[])))).flat().filter((f) => f.startsWith("demo-")).length;
  const parts = {
    people: people.count ?? 0,
    leads: leads.count ?? 0,
    invoices: invoices.count ?? 0,
    receipts: receipts.count ?? 0,
    costs: costs.count ?? 0,
    methods: methods.count ?? 0,
    portal: (links.count ?? 0) + (sessions.count ?? 0),
    messages,
  };
  return { parts, total: Object.values(parts).reduce((a, b) => a + b, 0) };
}

const command = process.argv[2];
if (process.argv[1]?.endsWith("demo-data.mts")) {
  const run = { add, remove, check: async () => console.log(JSON.stringify(await count())) }[command ?? ""];
  if (!run) {
    console.error("Use: add, remove or check");
    process.exit(1);
  }
  run().catch((error: Error) => {
    console.error(error.message);
    process.exit(1);
  });
}
