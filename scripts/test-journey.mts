// Checks each client's journey step and what's next, and the "Needs attention" rules:
// npm run test:journey
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

// The CRM code imports "@/lib/…" and leaves off ".ts", the way Next.js builds it.
const root = fileURLToPath(new URL("..", import.meta.url));
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "server-only") return { url: "data:text/javascript,", shortCircuit: true };
    const base = specifier.startsWith("@/")
      ? root + specifier.slice(2)
      : specifier.startsWith(".") && context.parentURL?.startsWith("file:")
        ? fileURLToPath(new URL(specifier, context.parentURL))
        : null;
    if (base && !/\.[cm]?[jt]sx?$/.test(base)) {
      for (const candidate of [`${base}.ts`, `${base}/index.ts`]) if (existsSync(candidate)) return { url: pathToFileURL(candidate).href, shortCircuit: true };
    }
    if (base && specifier.startsWith("@/")) return { url: pathToFileURL(base).href, shortCircuit: true };
    return next(specifier, context);
  },
});

const { journeyFor, attentionItems, attentionText, ATTENTION_KINDS } = await import("../lib/crm/journey.ts");
type Input = Parameters<typeof journeyFor>[0];
type Rows = Parameters<typeof attentionItems>[0];

const TODAY = "2027-01-10";
const NOW = new Date("2027-01-10T06:00:00Z");

const base = (over: Partial<Input> = {}): Input => ({ leadId: 7, source: "website", deliveredOn: null, hasSale: false, proposals: [], contracts: [], payments: [], work: [], ...over });
const pay = (id: number, over: Partial<Input["payments"][number]> = {}): Input["payments"][number] => ({
  id,
  status: "planned",
  label: id === 1 ? "First half" : "Second half",
  amount_usd: 500,
  due_on: null,
  sent_at: null,
  client_says_paid_at: null,
  invoice_no: null,
  token: `pay-${id}`,
  ...over,
});
const accepted = { id: 3, status: "accepted", valid_until: "2027-01-20", token: "prop-3" };
const signed = { id: 4, status: "signed", sent_at: "2027-01-02T10:00:00Z", token: "con-4" };
const states = (j: ReturnType<typeof journeyFor>) => Object.fromEntries(j.steps.map((s) => [s.key, s.state]));

test("a new lead starts at the proposal", () => {
  const j = journeyFor(base(), TODAY);
  assert.equal(j.current, "proposal");
  assert.equal(states(j).lead, "done");
  assert.equal(j.next.text, "Write a proposal.");
  assert.deepEqual(j.next.action, { label: "Write a proposal", href: "/admin/crm/leads/7#proposal" });
  assert.equal(j.next.waiting, false);
  assert.equal(j.client.action, null);
  assert.equal(j.contract, "none");
  assert.equal(j.due, 0);
});

test("a sent proposal waits for them, and one that ran out says so", () => {
  const open = journeyFor(base({ proposals: [{ id: 2, status: "sent", valid_until: "2027-01-20", token: "prop-2" }] }), TODAY);
  assert.equal(open.current, "proposal");
  assert.equal(open.next.waiting, true);
  assert.match(open.next.text, /open until 20 Jan 2027/);
  assert.deepEqual(open.client.action, { label: "Open the proposal", href: "/proposal/prop-2" });

  const gone = journeyFor(base({ proposals: [{ id: 2, status: "sent", valid_until: "2027-01-05", token: "prop-2" }] }), TODAY);
  assert.match(gone.next.text, /ran out on 5 Jan 2027/);
  assert.equal(gone.next.waiting, false);
  assert.equal(gone.client.action, null, "the client isn't sent to a proposal they can't accept");
});

test("after acceptance the contract is next: check the draft, then wait for the signature", () => {
  const draft = journeyFor(base({ proposals: [accepted], contracts: [{ id: 4, status: "draft", sent_at: null, token: "con-4" }] }), TODAY);
  assert.equal(draft.current, "contract");
  assert.equal(states(draft).proposal, "done");
  assert.equal(draft.next.action?.href, "/admin/crm/contracts/4");
  assert.equal(draft.contract, "draft");
  assert.equal(draft.client.action, null);

  const sent = journeyFor(base({ proposals: [accepted], contracts: [{ id: 4, status: "sent", sent_at: "2027-01-08T10:00:00Z", token: "con-4" }] }), TODAY);
  assert.equal(sent.next.waiting, true);
  assert.match(sent.next.text, /Sent 8 Jan 2027/);
  assert.deepEqual(sent.client.action, { label: "Read and sign", href: "/contract/con-4" });
  assert.equal(sent.contract, "sent");

  const voided = journeyFor(base({ proposals: [accepted], contracts: [{ id: 4, status: "void", sent_at: null, token: "con-4" }] }), TODAY);
  assert.equal(voided.next.text, "Make the contract.");
  assert.equal(voided.contract, "none");
});

test("a Fiverr or Upwork order skips the contract", () => {
  const j = journeyFor(base({ source: "fiverr", hasSale: true, payments: [pay(1, { status: "invoiced", invoice_no: "INV-2027-0001", due_on: "2027-01-20" })] }), TODAY);
  assert.equal(states(j).contract, "skipped");
  assert.equal(j.current, "deposit");
  assert.equal(j.contract, "not needed");
  // A contract you did send still counts.
  const withOne = journeyFor(base({ source: "upwork", hasSale: true, contracts: [{ id: 9, status: "sent", sent_at: "2027-01-09T00:00:00Z", token: "c" }] }), TODAY);
  assert.equal(withOne.current, "contract");
});

test("the deposit: send the invoice, wait, chase it when late, check it when they say they paid", () => {
  const input = (first: Partial<Input["payments"][number]>) =>
    base({ proposals: [accepted], contracts: [signed], payments: [pay(1, { status: "invoiced", invoice_no: "INV-2027-0001", ...first }), pay(2)] });

  const unsent = journeyFor(input({ due_on: "2027-01-20" }), TODAY);
  assert.equal(unsent.current, "deposit");
  assert.equal(unsent.next.text, "Send INV-2027-0001 for $500 (first half).");
  assert.equal(unsent.next.action?.href, "/admin/crm/invoices/1");
  assert.deepEqual(unsent.client.action, { label: "See how to pay", href: "/invoice/pay-1" });
  assert.equal(unsent.due, 1000);

  const waiting = journeyFor(input({ due_on: "2027-01-20", sent_at: "2027-01-06T00:00:00Z" }), TODAY);
  assert.equal(waiting.next.waiting, true);
  assert.match(waiting.next.text, /Waiting for \$500 on INV-2027-0001, due 20 Jan 2027/);

  const late = journeyFor(input({ due_on: "2027-01-08", sent_at: "2027-01-01T00:00:00Z" }), TODAY);
  assert.match(late.next.text, /is late: it was due 8 Jan 2027/);
  assert.match(late.client.text, /which was due 8 Jan 2027/);

  const says = journeyFor(input({ due_on: "2027-01-08", sent_at: "2027-01-01T00:00:00Z", client_says_paid_at: "2027-01-09T00:00:00Z" }), TODAY);
  assert.match(says.next.text, /They say they've paid INV-2027-0001/);
  assert.equal(says.next.action?.label, "Check the payment");
  assert.match(says.client.text, /checking your payment/);
  assert.equal(says.client.action, null);
});

test("once the deposit is in, the work is under way until every job is delivered", () => {
  const paid = [pay(1, { status: "paid", invoice_no: "INV-2027-0001" }), pay(2)];
  const solo = journeyFor(base({ proposals: [accepted], contracts: [signed], payments: paid }), TODAY);
  assert.equal(solo.current, "progress");
  assert.equal(solo.next.action?.label, "Mark it delivered");
  assert.equal(solo.due, 500);

  const team = journeyFor(base({ proposals: [accepted], contracts: [signed], payments: paid, work: [{ status: "delivered" }, { status: "todo" }] }), TODAY);
  assert.equal(team.next.text, "The work is under way: 1 of 2 jobs delivered.");
  assert.equal(team.next.waiting, true);

  const built = journeyFor(base({ proposals: [accepted], contracts: [signed], payments: paid, work: [{ status: "delivered" }] }), TODAY);
  assert.equal(built.current, "delivered");
  assert.equal(states(built).progress, "done");
  assert.match(built.client.text, /checking everything/);
});

test("a client who says they've paid comes first, even while the work is under way", () => {
  const payments = [pay(1, { status: "paid", invoice_no: "INV-2027-0001" }), pay(2, { status: "invoiced", invoice_no: "INV-2027-0002", due_on: "2027-01-16", sent_at: "2027-01-06T00:00:00Z", client_says_paid_at: "2027-01-09T00:00:00Z" })];
  const j = journeyFor(base({ proposals: [accepted], contracts: [signed], payments, work: [{ status: "todo" }] }), TODAY);
  assert.equal(j.current, "progress", "the step stays where the work is");
  assert.match(j.next.text, /They say they've paid INV-2027-0002/);
  assert.equal(j.next.waiting, false, "the next move is yours");
  assert.deepEqual(j.next.action, { label: "Check the payment", href: "/admin/crm/invoices/2" });
  assert.match(j.client.text, /checking your payment/);
});

test("after delivery the rest is due, then the project closes", () => {
  const delivered = journeyFor(
    base({
      proposals: [accepted],
      contracts: [signed],
      deliveredOn: "2027-01-09",
      payments: [pay(1, { status: "paid" }), pay(2, { status: "invoiced", invoice_no: "INV-2027-0002", due_on: "2027-01-16" })],
    }),
    TODAY,
  );
  assert.equal(delivered.current, "paid");
  assert.equal(delivered.next.text, "Send INV-2027-0002 for $500 (second half).");

  const notYet = journeyFor(base({ proposals: [accepted], contracts: [signed], work: [{ status: "delivered" }], payments: [pay(1, { status: "paid" }), pay(2)] }), TODAY);
  assert.equal(notYet.current, "delivered");

  const closed = journeyFor(
    base({ proposals: [accepted], contracts: [signed], deliveredOn: "2027-01-09", payments: [pay(1, { status: "paid" }), pay(2, { status: "paid" }), pay(3, { status: "cancelled" })] }),
    TODAY,
  );
  assert.equal(closed.current, "closed");
  assert.ok(closed.steps.every((s) => s.state === "done"));
  assert.equal(closed.due, 0, "a cancelled payment is never due");
  assert.equal(closed.next.action, null);
});

test("a payment still planned after delivery is invoiced by hand", () => {
  const j = journeyFor(base({ source: "fiverr", hasSale: true, deliveredOn: null, work: [], payments: [pay(1, { status: "paid" }), pay(2)] }), TODAY);
  assert.equal(j.current, "progress", "the money waits until the work is delivered");
  const onlyMoney = journeyFor(base({ source: "fiverr", hasSale: true, deliveredOn: "2027-01-09", payments: [pay(1, { status: "paid" }), pay(2)] }), TODAY);
  assert.equal(onlyMoney.current, "paid");
  assert.equal(onlyMoney.next.text, "Invoice second half ($500).");
});

/* ------------------------------------------------------------ Needs attention */

const empty = (): Rows => ({ payments: [], contracts: [], proposals: [], jobs: [], partnerLeads: [], emails: [] });

test("late invoices, and clients who say they paid (which wins over late)", () => {
  const rows = empty();
  rows.payments = [
    { id: 1, lead_name: "Sara", label: "First half", invoice_no: "INV-2027-0001", amount_usd: 500, due_on: "2027-01-07", status: "invoiced", client_says_paid_at: null },
    { id: 2, lead_name: "Ali", label: "Deposit", invoice_no: "INV-2027-0002", amount_usd: 300, due_on: "2027-01-05", status: "invoiced", client_says_paid_at: "2027-01-09T00:00:00Z" },
    { id: 3, lead_name: "Due later", label: "x", invoice_no: "INV-2027-0003", amount_usd: 1, due_on: "2027-01-10", status: "invoiced", client_says_paid_at: null },
    { id: 4, lead_name: "Paid", label: "x", invoice_no: "INV-2027-0004", amount_usd: 1, due_on: "2027-01-01", status: "paid", client_says_paid_at: null },
  ];
  const items = attentionItems(rows, TODAY, NOW);
  assert.deepEqual(
    items.map((i) => [i.kind, i.href]),
    [
      ["says_paid", "/admin/crm/invoices/2"],
      ["late_invoice", "/admin/crm/invoices/1"],
    ],
  );
  assert.equal(items[1].title, "Sara: INV-2027-0001 is 3 days late");
});

test("contracts unsigned after three days", () => {
  const rows = empty();
  rows.contracts = [
    { id: 1, lead_name: "Old", title: "Website agreement", status: "sent", sent_at: "2027-01-07T05:00:00Z" },
    { id: 2, lead_name: "New", title: "App agreement", status: "sent", sent_at: "2027-01-08T06:00:00Z" },
    { id: 3, lead_name: "Done", title: "x", status: "signed", sent_at: "2027-01-01T00:00:00Z" },
  ];
  const items = attentionItems(rows, TODAY, NOW);
  assert.deepEqual(
    items.map((i) => i.title),
    ["Old: not signed after 3 days"],
  );
});

test("proposals running out within two days, or in the last week", () => {
  const rows = empty();
  const p = (id: number, valid_until: string, status = "sent") => ({ id, lead_name: `P${id}`, title: "Website", status, valid_until });
  rows.proposals = [p(1, "2027-01-10"), p(2, "2027-01-12"), p(3, "2027-01-13"), p(4, "2027-01-04"), p(5, "2027-01-02"), p(6, "2027-01-11", "accepted")];
  const titles = attentionItems(rows, TODAY, NOW).map((i) => i.title);
  // P3 has three days left and P5 ran out over a week ago, so neither shows.
  assert.deepEqual(titles, ["P4: the proposal ran out on 4 Jan 2027", "P1: the proposal runs out today", "P2: the proposal runs out in 2 days"]);
});

test("late jobs, partner leads nobody contacted, and failed emails", () => {
  const rows = empty();
  rows.jobs = [
    { id: 1, lead_name: "Sara", person_name: "Usman", work: "Build the pages", due_on: "2027-01-09", status: "in_progress" },
    { id: 2, lead_name: "Sara", person_name: "Usman", work: "Done one", due_on: "2027-01-01", status: "delivered" },
    { id: 3, lead_name: "Sara", person_name: "Usman", work: "Due today", due_on: "2027-01-10", status: "todo" },
  ];
  rows.partnerLeads = [
    { id: 11, name: "Bright Dental", business: "", partner_name: "Hamza", stage: "new", created_at: "2027-01-07T00:00:00Z" },
    { id: 12, name: "Fresh", business: "", partner_name: "Hamza", stage: "new", created_at: "2027-01-09T00:00:00Z" },
    { id: 13, name: "Called", business: "", partner_name: "Hamza", stage: "contacted", created_at: "2027-01-01T00:00:00Z" },
  ];
  rows.emails = [
    { id: 21, lead_id: 5, lead_name: "Sara", subject: "Your invoice", status: "bounced", direction: "out", created_at: "2027-01-09T00:00:00Z" },
    { id: 22, lead_id: 5, lead_name: "Sara", subject: "Old", status: "failed", direction: "out", created_at: "2026-12-20T00:00:00Z" },
    { id: 23, lead_id: 5, lead_name: "Sara", subject: "Sent fine", status: "sent", direction: "out", created_at: "2027-01-09T00:00:00Z" },
    { id: 24, lead_id: null, lead_name: "", subject: "", status: "failed", direction: "out", created_at: "2027-01-09T00:00:00Z" },
  ];
  const items = attentionItems(rows, TODAY, NOW);
  assert.deepEqual(
    items.map((i) => `${i.kind} ${i.title} ${i.href}`),
    [
      "late_job Usman: 1 day late for Sara /admin/crm/work?show=late",
      "partner_lead Bright Dental: not contacted after 3 days /admin/crm/leads/11",
      "email_failed Sara: the email bounced /admin/crm/leads/5",
      "email_failed A lead: the email didn't send /admin/crm/email",
    ],
  );
});

test("the daily email lists each kind under its own heading", () => {
  const rows = empty();
  rows.payments = Array.from({ length: 17 }, (_, i) => ({
    id: i + 1,
    lead_name: `C${i + 1}`,
    label: "Deposit",
    invoice_no: null,
    amount_usd: 100,
    due_on: "2027-01-01",
    status: "invoiced",
    client_says_paid_at: null,
  }));
  rows.contracts = [{ id: 1, lead_name: "Old", title: "Website agreement", status: "sent", sent_at: "2027-01-01T00:00:00Z" }];
  const text = attentionText(attentionItems(rows, TODAY, NOW));
  assert.match(text, /^Late invoices \(17\)\n\n- C1: Deposit is 9 days late\. Deposit, \$100, due 1 Jan 2027\./);
  assert.match(text, /- And 2 more\./);
  assert.match(text, /Contracts not signed \(1\)\n\n- Old: not signed after 9 days\. Website agreement/);
  assert.equal(attentionText([]), "");
  assert.equal(new Set(ATTENTION_KINDS.map(([k]) => k)).size, 7, "seven kinds");
});
