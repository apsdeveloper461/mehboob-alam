// Checks how document text is laid out, how placeholders fill in, and what a proposal shows:
// npm run test:documents
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

// The document code imports "@/lib/…" and leaves off ".ts", the way Next.js builds it. This
// teaches Node the same, so the tests run the real files.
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

const { toBlocks, runs, blocksText } = await import("../lib/documents/format.ts");
const { fillDoc, unknownFields, fieldsIn } = await import("../lib/documents/fill.ts");
const { proposalModel, paymentParts, proposalState, pdfPages, contractModel, contractState, waitingTooLong, unfilledParts, groupedFingerprint, SIGNATURE_PATH } =
  await import("../lib/documents/model.ts");
const { readTemplates, TEMPLATES, TEMPLATE_KEYS, sampleProposal, sampleValues, SAMPLE_CLIENT, sampleContract, sampleContractValues } = await import("../lib/documents/kinds.ts");
const { contractFingerprint } = await import("../lib/documents/fingerprint.ts");
const { contractSignSchema } = await import("../lib/schemas/public.ts");
const { readDocLook, fromEmailLook, docLogo, readDetails, detailLines } = await import("../lib/documents/look.ts");
const { DEFAULT_LOOK } = await import("../lib/email-look.ts");

test("headings, paragraphs, lists, notes, buttons and page breaks", () => {
  const blocks = toBlocks(
    ["# Scope", "We build it.", "Then we launch.", "", "- one", "* two", "1. first", "2) second", "> mind this", "[Pay now](https://pay.example/x)", "---", "## Small"].join("\n"),
  );
  assert.deepEqual(
    blocks.map((b) => b.kind),
    ["heading", "p", "list", "list", "note", "button", "break", "heading"],
  );
  assert.deepEqual(blocks[0], { kind: "heading", level: 1, text: "Scope" });
  assert.deepEqual(blocks[1], { kind: "p", runs: [{ text: "We build it.\nThen we launch." }] }, "lines in one paragraph keep their break");
  assert.equal(blocks[2].kind === "list" && blocks[2].numbered, false);
  assert.equal(blocks[3].kind === "list" && blocks[3].numbered && blocks[3].items.length, 2, "a numbered list starts a new list");
  assert.deepEqual(blocks[5], { kind: "button", label: "Pay now", href: "https://pay.example/x" });
  assert.deepEqual(blocks[7], { kind: "heading", level: 2, text: "Small" });
});

test("Windows line ends and pasted spacing don't change the layout", () => {
  assert.deepEqual(toBlocks("Hello\r\n\r\n\r\n  - a  \r\n- b"), toBlocks("Hello\n\n- a\n- b"));
  assert.deepEqual(toBlocks("   \n\n"), []);
});

test("bold words and links become their own runs", () => {
  assert.deepEqual(runs("Pay **half** now"), [{ text: "Pay " }, { text: "half", bold: true }, { text: " now" }]);
  assert.deepEqual(runs("See https://site.example/a."), [{ text: "See " }, { text: "site.example/a", href: "https://site.example/a" }, { text: "." }]);
  assert.deepEqual(runs("a ** b"), [{ text: "a ** b" }], "an unclosed ** stays as typed");
  assert.match(blocksText(toBlocks("# T\n\n- x\n\n[Go](https://g.example)")), /T\n\n- x\n\nGo: https:\/\/g\.example/);
});

test("placeholders fill in, and an unknown one stays visible", () => {
  const values = { first_name: "Sara", business: "", price: "$2,400" };
  assert.equal(fillDoc("Hi {{first_name}}, it's {{ price }}.", values), "Hi Sara, it's $2,400.");
  assert.equal(fillDoc("Hi {{frist_name}}", values), "Hi {{frist_name}}", "a typo is left for you to see");
  assert.equal(fillDoc("Top\n{{business}}\nBottom", values), "Top\nBottom", "a line with only an empty detail goes");
  assert.equal(fillDoc("- {{business}}\n- kept", values), "- kept", "an empty list line goes too");
  assert.deepEqual(unknownFields("{{first_name}} {{oops}} {{oops}}", ["first_name"]), ["oops"]);
  assert.deepEqual(fieldsIn("{{a}}{{b}}{{a}}"), ["a", "b"]);
});

test("every starting template only uses details it knows", () => {
  for (const key of TEMPLATE_KEYS) {
    const kind = TEMPLATES[key];
    const known = kind.fields.map(([k]) => k);
    assert.deepEqual(unknownFields(kind.start.body + kind.start.subject, known), [], key);
  }
  const filled = fillDoc(TEMPLATES.proposal_email.start.body, sampleValues("Mehboob Alam"));
  assert.doesNotMatch(filled, /\{\{/);
  assert.equal(toBlocks(filled).filter((b) => b.kind === "button").length, 1, "the link becomes a button");
});

test("saved templates keep your words and fill gaps with the starting text", () => {
  const all = readTemplates({ proposal_terms: { subject: "", body: "## Mine" }, proposal_intro: { body: "   " }, junk: 1 });
  assert.equal(all.proposal_terms.body, "## Mine");
  assert.equal(all.proposal_intro.body, TEMPLATES.proposal_intro.start.body, "an empty saved text falls back");
  assert.equal(all.proposal_email.subject, TEMPLATES.proposal_email.start.subject);
  assert.deepEqual(Object.keys(readTemplates(null)).sort(), [...TEMPLATE_KEYS].sort());
});

test("payment parts always add up to the price", () => {
  for (const price of [0, 1, 999, 2400, 1001]) {
    for (const plan of ["half", "thirds", "full"] as const) {
      assert.equal(
        paymentParts(price, plan).reduce((s, p) => s + p.amount, 0),
        price,
        `${plan} of ${price}`,
      );
    }
  }
});

test("a proposal shows its opening, what they get, the price and the terms", () => {
  const p = sampleProposal("Hello **Sarah**.", "## Good to know\n- You own it.");
  const model = proposalModel(p, SAMPLE_CLIENT, "2027-01-01");
  assert.deepEqual(
    model.sections.map((s) => s.type),
    ["text", "checklist", "price", "text"],
  );
  const price = model.sections[2];
  assert.ok(price.type === "price");
  assert.equal(price.total, "$2,400");
  assert.deepEqual(price.lines, [
    ["First half, to start", "$1,200"],
    ["Second half, on delivery", "$1,200"],
  ]);
  assert.equal(model.to.name, "Sarah Khan");
  assert.equal(model.stamp, undefined, "an open proposal has no stamp");
  assert.equal(proposalModel({ ...p, intro: " ", terms: "" }, SAMPLE_CLIENT, "2027-01-01").sections.length, 2, "empty parts are left out");
});

test("a page break starts a new PDF page, even in a short section", () => {
  const text = (body: string, heading?: string) => ({ type: "text" as const, heading, blocks: toBlocks(body) });
  const price = { type: "price" as const, heading: "Price", label: "Fixed price", total: "$1", detail: [], lines: [] as [string, string][] };
  const pages = pdfPages([text("Hello"), price, text("## Good to know\n- a\n\n---\n\n# Next steps\n\n1. Accept", "Terms"), text("---")]);
  assert.equal(pages.length, 3);
  assert.deepEqual(
    pages.map((p) => p.map((s) => s.type)),
    [["text", "price", "text"], ["text"], []],
  );
  assert.equal(pages[0][2].type === "text" && pages[0][2].heading, "Terms", "the heading stays before the break");
  assert.equal(pages[1][0].type === "text" && pages[1][0].heading, undefined);
  assert.deepEqual(pdfPages([text("No breaks")]).length, 1);
});

test("where a proposal stands", () => {
  const base = { status: "sent" as const, valid_until: "2027-01-10", viewed_at: null };
  assert.equal(proposalState(base, "2027-01-05"), "sent");
  assert.equal(proposalState({ ...base, viewed_at: "2027-01-02T10:00:00Z" }, "2027-01-05"), "opened");
  assert.equal(proposalState(base, "2027-01-11"), "ended");
  assert.equal(proposalState({ ...base, status: "accepted" }, "2027-02-01"), "accepted", "accepted stays accepted after the date");
  const ended = proposalModel({ ...sampleProposal("", ""), valid_until: "2026-12-01" }, SAMPLE_CLIENT, "2027-01-01");
  assert.equal(ended.stamp?.tone, "late");
});

test("the document look starts from the email look and survives bad saves", () => {
  const email = { ...DEFAULT_LOOK, ink: "#111111", headerBg: "navy" as const };
  const look = readDocLook({ paper: "letter", ink: "not a colour" }, email);
  assert.equal(look.paper, "letter");
  assert.equal(look.ink, "#111111", "a broken saved colour falls back to the email look; the rest is kept");
  assert.equal(readDocLook(undefined, email).headerBg, "navy");
  assert.equal(fromEmailLook(DEFAULT_LOOK).pageNumbers, true);
  const logo = docLogo({ ...look, logo: "main", logoColour: "auto", headerBg: "navy", logoSize: "medium", logoUrl: "" });
  assert.equal(logo?.file, "main-white.png", "white logo on a dark band");
  assert.equal(docLogo({ ...look, logo: "none", logoUrl: "" }), null);
});

test("your details: empty lines are left out", () => {
  const d = readDetails({ name: "Studio", email: "hi@studio.example", address: "1 Road\n\nTown", website: "https://studio.example/" });
  assert.deepEqual(detailLines(d), ["hi@studio.example", "studio.example", "1 Road", "Town"]);
  assert.equal(readDetails({ email: "not an email" }).email, "", "a broken save goes back to the defaults");
});

/* ------------------------------------------------------------ Contracts */

const fp = /^[0-9a-f]{64}$/;

test("the contract fingerprint: the same words give the same one, any change a new one", () => {
  const c = sampleContract("## Payment\nPaid in two parts.");
  const base = contractFingerprint(c, SAMPLE_CLIENT, "Mehboob Alam");
  assert.match(base, fp);
  assert.equal(contractFingerprint({ ...c }, SAMPLE_CLIENT, "Mehboob Alam"), base, "same words, same fingerprint");
  assert.equal(contractFingerprint({ ...c, body: "## Payment\r\nPaid in two parts.\n\n" }, SAMPLE_CLIENT, "Mehboob Alam"), base, "line ends and trailing space don't count");
  for (const changed of [
    { ...c, body: "## Payment\nPaid in three parts." },
    { ...c, title: `${c.title}!` },
    { ...c, price_usd: c.price_usd + 1 },
    { ...c, payment_plan: "full" as const },
    { ...c, scope: [...c.scope, "One more thing"] },
    { ...c, client_name: "Someone Else" },
  ])
    assert.notEqual(contractFingerprint(changed, SAMPLE_CLIENT, "Mehboob Alam"), base);
});

test("once sent, the parties are fixed: editing the lead doesn't change what was signed", () => {
  const sent = sampleContract("Words.");
  const before = contractFingerprint(sent, SAMPLE_CLIENT, "Mehboob Alam");
  assert.equal(
    contractFingerprint({ ...sent, owner_name: "Mehboob Alam" }, { ...SAMPLE_CLIENT, name: "Renamed" }, "Other Name"),
    contractFingerprint({ ...sent, owner_name: "Mehboob Alam" }, SAMPLE_CLIENT, "Mehboob Alam"),
  );
  const draft = { ...sent, status: "draft" as const };
  assert.notEqual(contractFingerprint(draft, { ...SAMPLE_CLIENT, name: "Renamed" }, "Mehboob Alam"), contractFingerprint(draft, SAMPLE_CLIENT, "Mehboob Alam"), "a draft follows the lead");
  assert.match(before, fp);
});

test("a contract shows the work, the price, the agreement and both signatures", () => {
  const c = sampleContract("## Ownership\nYou own it once it's paid.");
  const model = contractModel(c, SAMPLE_CLIENT, "Mehboob Alam", "2027-01-01");
  assert.equal(model.label, "Service agreement");
  assert.deepEqual(
    model.sections.map((s) => s.type),
    ["checklist", "price", "text", "signatures"],
  );
  const sigs = model.sections.at(-1);
  assert.ok(sigs?.type === "signatures");
  assert.equal(sigs.parties[1].signed, false);
  assert.ok(sigs.parties[1].lines.includes("Not signed yet"));
  assert.equal(model.stamp?.text, "Waiting for your signature");

  const hash = contractFingerprint(c, SAMPLE_CLIENT, "Mehboob Alam");
  const signed = contractModel(
    { ...c, status: "signed", signed_at: "2027-01-03T10:15:00Z", signer_name: "Sarah Khan", signer_ip: "203.0.113.9", signature: "M10 20 L30 40", fingerprint: hash },
    SAMPLE_CLIENT,
    "Mehboob Alam",
    "2027-01-03",
  );
  assert.equal(signed.stamp?.tone, "good");
  const record = signed.sections.at(-1);
  assert.ok(record?.type === "facts");
  assert.ok(record.rows.some(([k, v]) => k === "Signed at" && v.includes("10:15 UTC")));
  assert.ok(record.rows.some(([k, v]) => k.startsWith("Fingerprint") && v === groupedFingerprint(hash) && v.split(" ").length === 8));
  const who = signed.sections.find((s) => s.type === "signatures");
  assert.ok(who?.type === "signatures");
  assert.equal(who.parties[1].drawn, "M10 20 L30 40");
});

test("where a contract stands", () => {
  const now = Date.parse("2027-01-10T12:00:00Z");
  assert.equal(contractState({ status: "draft", viewed_at: null }), "draft");
  assert.equal(contractState({ status: "sent", viewed_at: null }), "sent");
  assert.equal(contractState({ status: "sent", viewed_at: "2027-01-02T00:00:00Z" }), "opened");
  assert.equal(contractState({ status: "signed", viewed_at: "2027-01-02T00:00:00Z" }), "signed");
  assert.equal(waitingTooLong({ status: "sent", sent_at: "2027-01-06T12:00:00Z" }, now), true, "4 days unsigned");
  assert.equal(waitingTooLong({ status: "sent", sent_at: "2027-01-08T12:00:00Z" }, now), false);
  assert.equal(waitingTooLong({ status: "signed", sent_at: "2027-01-01T12:00:00Z" }, now), false);
});

test("the starting contract leaves the governing law for you, and its emails carry the link", () => {
  assert.deepEqual(unfilledParts(TEMPLATES.contract_body.start.body), ["[add your country or state]"]);
  const filled = fillDoc(TEMPLATES.contract_body.start.body, sampleContractValues("Mehboob Alam"));
  assert.doesNotMatch(filled, /\{\{/);
  assert.match(filled, /\$2,400, paid half to start, half on delivery/);
  const mail = fillDoc(TEMPLATES.contract_email.start.body, sampleContractValues("Mehboob Alam"));
  assert.equal(toBlocks(mail).filter((b) => b.kind === "button").length, 1, "the link becomes a button");
});

test("signing: a typed name and the box are needed; a drawing is optional and only strokes", () => {
  const good = { name: "Sarah Khan", agree: "on", signature: "", fingerprint: "a".repeat(64) };
  assert.equal(contractSignSchema.safeParse(good).success, true);
  assert.equal(contractSignSchema.safeParse({ ...good, signature: "M10 20 L30.5 40 M50 60 L70 80" }).success, true);
  assert.equal(contractSignSchema.safeParse({ ...good, agree: undefined }).success, false);
  assert.equal(contractSignSchema.safeParse({ ...good, name: "S" }).success, false);
  assert.equal(contractSignSchema.safeParse({ ...good, fingerprint: "nope" }).success, false);
  for (const bad of ["M10 20 Z", "<script>", "M-5 20", "M1000 20", "M10 20 C1 2 3 4"]) {
    assert.equal(SIGNATURE_PATH.test(bad), false, bad);
    assert.equal(contractSignSchema.safeParse({ ...good, signature: bad }).success, false, bad);
  }
});

/* ------------------------------------------------------------ Invoices */

const { invoiceModel, invoiceState, invoiceLate, howToPay } = await import("../lib/documents/model.ts");
const { sampleInvoice, sampleInvoiceValues, invoiceValues, SAMPLE_TITLE } = await import("../lib/documents/kinds.ts");
const { detailsSchema, DEFAULT_DETAILS } = await import("../lib/documents/look.ts");
const { methodSchema } = await import("../lib/schemas/money.ts");
const { invoiceSchema, markPaidSchema } = await import("../lib/schemas/crm.ts");

const wise = { name: "Wise", instructions: "Send it to my Wise account.\n\n- Put the invoice number in the reference", pay_link: "https://wise.com/pay/r/example" };
const invoice = (over: Record<string, unknown> = {}) => ({ ...sampleInvoice(false), issued_on: "2027-01-02", due_on: "2027-01-09", created_at: "2027-01-02T10:00:00Z", ...over });
const extra = (today: string) => ({ title: SAMPLE_TITLE, methods: [wise], notes: "Please pay by the due date.", receiptNote: "Thank you: it arrived.", today });
const headings = (m: ReturnType<typeof invoiceModel>) => m.sections.map((s) => ("heading" in s ? s.heading : undefined));

test("an invoice is due, then late; paid, it's a receipt; cancelled, nothing is owed", () => {
  const due = invoiceModel(invoice(), SAMPLE_CLIENT, extra("2027-01-05"));
  assert.equal(due.kind, "invoice");
  assert.equal(due.number, invoice().invoice_no);
  assert.deepEqual(due.stamp, { text: "Due 9 Jan 2027", tone: "due" });
  assert.equal(due.to.heading, "Billed to");
  assert.ok(headings(due).includes("How to pay"));
  assert.match(JSON.stringify(due.sections), /Please pay by the due date/);
  assert.equal(invoiceModel(invoice(), SAMPLE_CLIENT, extra("2027-01-10")).stamp?.tone, "late", "past the due date");
  assert.equal(invoiceModel(invoice(), SAMPLE_CLIENT, extra("2027-01-09")).stamp?.tone, "due", "due today isn't late");

  const paid = invoiceModel(invoice({ status: "paid", paid_on: "2027-01-07" }), SAMPLE_CLIENT, extra("2027-01-10"));
  assert.equal(paid.kind, "receipt");
  assert.equal(paid.label, "Receipt");
  assert.deepEqual(paid.stamp, { text: "Paid on 7 Jan 2027", tone: "good" });
  assert.equal(paid.to.heading, "Received from");
  assert.ok(!headings(paid).includes("How to pay"), "a receipt doesn't ask for money");
  assert.match(JSON.stringify(paid.sections), /Thank you: it arrived/);
  const price = paid.sections.find((s) => s.type === "price");
  assert.ok(price?.type === "price");
  assert.deepEqual(price.lines.at(-1), ["Left to pay", "$0"]);

  const cancelled = invoiceModel(invoice({ status: "cancelled" }), SAMPLE_CLIENT, extra("2027-01-10"));
  assert.equal(cancelled.stamp?.tone, "void");
  assert.ok(!headings(cancelled).includes("How to pay"));
  const none = cancelled.sections.find((s) => s.type === "price");
  assert.ok(none?.type === "price");
  assert.deepEqual(none.lines.at(-1), ["To pay", "$0"]);
  assert.equal(invoiceModel(invoice({ status: "planned", invoice_no: null }), SAMPLE_CLIENT, extra("2027-01-05")).number, undefined);
});

test("how to pay uses your words and pay links; with none set up, it asks them to reply", () => {
  const blocks = howToPay([wise, { name: "Empty", instructions: "   ", pay_link: "" }]);
  assert.deepEqual(blocks[0], { kind: "heading", level: 3, text: "Wise" });
  assert.ok(blocks.some((b) => b.kind === "list"));
  assert.ok(blocks.some((b) => b.kind === "button" && b.href === wise.pay_link && b.label === "Pay with Wise"));
  assert.ok(!JSON.stringify(blocks).includes("Empty"), "a method without words is left out");
  const reply = howToPay([]);
  assert.equal(reply.length, 1);
  assert.match(blocksText(reply), /Reply to my email/);
});

test("where an invoice stands", () => {
  const base = { status: "invoiced" as const, due_on: "2027-01-09", sent_at: null, viewed_at: null, client_says_paid_at: null };
  assert.equal(invoiceState(base, "2027-01-05"), "unsent");
  assert.equal(invoiceState({ ...base, sent_at: "2027-01-02T10:00:00Z" }, "2027-01-05"), "sent");
  assert.equal(invoiceState({ ...base, sent_at: "2027-01-02T10:00:00Z", viewed_at: "2027-01-03T10:00:00Z" }, "2027-01-05"), "opened");
  assert.equal(invoiceState({ ...base, sent_at: "2027-01-02T10:00:00Z" }, "2027-01-10"), "late");
  assert.equal(invoiceState({ ...base, client_says_paid_at: "2027-01-10T10:00:00Z" }, "2027-01-11"), "says_paid", "their word comes before late");
  assert.equal(invoiceState({ ...base, status: "paid" }, "2027-01-11"), "paid");
  assert.equal(invoiceState({ ...base, status: "planned", due_on: null }, "2027-01-11"), "planned");
  assert.equal(invoiceLate({ status: "invoiced", due_on: null }, "2027-01-11"), false, "no due date, never late");
});

test("invoice and receipt emails fill in and carry their link", () => {
  for (const [key, paid] of [
    ["invoice_email", false],
    ["receipt_email", true],
    ["invoice_notes", false],
    ["receipt_note", true],
  ] as const) {
    const values = sampleInvoiceValues("Mehboob Alam", paid);
    const filled = fillDoc(TEMPLATES[key].start.subject + TEMPLATES[key].start.body, values);
    assert.doesNotMatch(filled, /\{\{/, key);
    if (TEMPLATES[key].email) assert.equal(toBlocks(fillDoc(TEMPLATES[key].start.body, values)).filter((b) => b.kind === "button").length, 1, key);
  }
  assert.match(fillDoc(TEMPLATES.receipt_email.start.body, sampleInvoiceValues("Mehboob Alam", true)), /arrived on \d/);
  const unnumbered = invoiceValues({ ...invoice(), invoice_no: null }, SAMPLE_CLIENT, { myName: "Me", title: "" });
  assert.equal(unnumbered.invoice_no, "the invoice number");
  assert.equal(unnumbered.title, invoice().label, "with no project title, the line stands in");
  assert.equal(unnumbered.first_name, SAMPLE_CLIENT.name.split(" ")[0]);
});

test("invoice numbers: the prefix is letters and digits, the days to pay a sensible number", () => {
  const ok = (over: Record<string, unknown>) => detailsSchema.safeParse({ ...DEFAULT_DETAILS, ...over });
  assert.equal(ok({ invoicePrefix: " inv " }).data?.invoicePrefix, "INV");
  assert.equal(ok({ invoicePrefix: "MA2027" }).success, true);
  for (const bad of ["", "IN-V", "IN V", "ELEVENCHARS", "INV/"]) assert.equal(ok({ invoicePrefix: bad }).success, false, bad);
  assert.equal(ok({ dueDays: "14" }).data?.dueDays, 14);
  assert.equal(ok({ dueDays: 0 }).success, true);
  for (const bad of [-1, 91, 2.5, "soon"]) assert.equal(ok({ dueDays: bad }).success, false, String(bad));
  assert.equal(readDetails({ name: "Me" }).invoicePrefix, "INV", "details saved before invoices get the defaults");
  assert.equal(readDetails({ name: "Me" }).dueDays, 7);
  // The database checks every number the same way: PREFIX-YEAR-0001.
  const number = /^[A-Z0-9]{1,10}-[0-9]{4}-[0-9]{4,}$/;
  assert.ok(number.test(`${ok({ invoicePrefix: "ma2027x" }).data?.invoicePrefix}-2027-0001`));
  assert.ok(number.test("INV-2027-12345"), "past 9,999 it keeps counting");
});

test("payment methods: how to pay is optional, and a pay link must be https", () => {
  const method = (over: Record<string, unknown>) => methodSchema.safeParse({ name: "Wise", transaction_bp: "1", withdrawal_bp: "", ...over });
  assert.deepEqual(method({}).data && { instructions: method({}).data!.instructions, pay_link: method({}).data!.pay_link }, { instructions: "", pay_link: "" });
  assert.equal(method({ pay_link: "https://wise.com/pay/r/x" }).success, true);
  for (const bad of ["http://wise.com/pay", "javascript:alert(1)", "wise.com/pay"]) assert.equal(method({ pay_link: bad }).success, false, bad);
  assert.equal(method({ instructions: "x".repeat(2001) }).success, false);
});

test("marking paid: the day is needed, the receipt box is a yes or no", () => {
  assert.deepEqual(markPaidSchema.parse({ paid_on: "2027-01-07", email_receipt: "on" }), { paid_on: "2027-01-07", email_receipt: true });
  assert.equal(markPaidSchema.parse({ paid_on: "2027-01-07" }).email_receipt, false);
  assert.equal(markPaidSchema.safeParse({ paid_on: "" }).success, false);
  assert.equal(invoiceSchema.safeParse({ label: "First half", due_on: "", notes: "" }).success, true);
  assert.equal(invoiceSchema.safeParse({ label: " ", due_on: "", notes: "" }).success, false);
});

test("payout receipts: amount, what it pays for, their balance and the note", async () => {
  const { payoutModel } = await import("../lib/documents/model.ts");
  const { samplePayout, SAMPLE_PAYEE } = await import("../lib/documents/kinds.ts");
  const p = { ...samplePayout(), receipt_no: "PAY-2027-0001", paid_on: "2027-01-05" };
  const model = payoutModel(p, SAMPLE_PAYEE, { note: "Thank you." });
  assert.equal(model.label, "Payout receipt");
  assert.equal(model.number, "PAY-2027-0001");
  assert.equal(model.title, "Payment to Ali Raza");
  assert.deepEqual(model.stamp, { text: "Paid on 5 Jan 2027", tone: "good" });
  assert.deepEqual(model.to, { heading: "Paid to", name: "Ali Raza", lines: ["Partner", "ali@example.com"] });
  assert.deepEqual(model.facts, [
    ["Paid on", "5 Jan 2027"],
    ["Paid through", "Wise"],
  ]);
  const price = model.sections[0];
  assert.ok(price.type === "price");
  assert.equal(price.total, "$450");
  assert.deepEqual(price.lines, [
    ["Clinic website for Bright Smile Clinic: brought the client", "$300"],
    ["Booking app for Ali Dental: brought the client", "$150"],
  ]);
  const balance = model.sections[1];
  assert.ok(balance.type === "facts");
  assert.deepEqual(balance.rows, [
    ["Owed to you before this", "$600"],
    ["Paid now", "$450"],
    ["Still owed to you", "$150"],
  ]);
  assert.equal(model.sections.at(-1)?.type, "text");

  // Paid past what's owed, with cents.
  const ahead = payoutModel({ ...p, amount_cents: 12_345, covers: [], owed_before_cents: 0, owed_after_cents: 0, ahead_cents: 12_345, method: "" }, SAMPLE_PAYEE, { note: "" });
  const aheadPrice = ahead.sections[0];
  assert.ok(aheadPrice.type === "price");
  assert.deepEqual(aheadPrice.lines, [["Paid ahead of what's owed", "$123.45"]]);
  assert.deepEqual(ahead.facts, [["Paid on", "5 Jan 2027"]], "no method, no line for it");
  assert.equal(ahead.sections.length, 2, "an empty note adds nothing");

  // A payout recorded before receipts existed shows the amount only.
  const old = payoutModel({ ...p, covers: [], owed_before_cents: null, owed_after_cents: null, ahead_cents: null }, SAMPLE_PAYEE, { note: "" });
  assert.equal(old.sections.length, 1);
  const oldPrice = old.sections[0];
  assert.ok(oldPrice.type === "price");
  assert.deepEqual(oldPrice.lines, [["Paid", "$450"]]);
});

test("payout templates fill in, and the receipt prefix is checked like the invoice one", async () => {
  const { samplePayout, payoutValues, SAMPLE_PAYEE } = await import("../lib/documents/kinds.ts");
  const values = payoutValues({ ...samplePayout(), receipt_no: "PAY-2027-0007", paid_on: "2027-01-05" }, SAMPLE_PAYEE, { myName: "Me", link: "https://x/payout/1" });
  const templates = readTemplates({});
  assert.equal(fillDoc(templates.payout_email.subject, values), "Payment sent: $450 (PAY-2027-0007)");
  assert.match(fillDoc(templates.payout_email.body, values), /^Hi Ali,/);
  assert.match(fillDoc(templates.payout_email.body, values), /\(https:\/\/x\/payout\/1\)/);
  assert.equal(fillDoc(templates.payout_note.body, values), "Thank you for your work. This confirms I sent you $450 on 5 Jan 2027. Keep it for your records.");
  assert.equal(values.still_owed, "$150");

  const { detailsSchema, DEFAULT_DETAILS } = await import("../lib/documents/look.ts");
  const ok = (over: Record<string, unknown>) => detailsSchema.safeParse({ ...DEFAULT_DETAILS, ...over });
  assert.equal(ok({ payoutPrefix: " pay " }).data?.payoutPrefix, "PAY");
  for (const bad of ["", "PA-Y", "ELEVENCHARS"]) assert.equal(ok({ payoutPrefix: bad }).success, false, bad);
  assert.equal(readDetails({ name: "Me" }).payoutPrefix, "PAY", "details saved before payout receipts get the default");
});

test("recording a payout: the receipt box is a yes or no, and the words have a limit", async () => {
  const { recordPayoutSchema, payoutNotesSchema } = await import("../lib/schemas/people.ts");
  const parsed = recordPayoutSchema.parse({ amount_cents: "450", paid_on: "2027-01-05", method: "Wise", note: "", email_receipt: "on" });
  assert.equal(parsed.amount_cents, 45_000);
  assert.equal(parsed.email_receipt, true);
  assert.equal(recordPayoutSchema.parse({ amount_cents: "1", paid_on: "2027-01-05", method: "", note: "" }).email_receipt, false);
  assert.equal(recordPayoutSchema.safeParse({ amount_cents: "0", paid_on: "2027-01-05", method: "", note: "" }).success, false);
  assert.equal(payoutNotesSchema.safeParse({ notes: "x".repeat(5001) }).success, false);
  assert.equal(payoutNotesSchema.parse({ notes: "  Thanks  " }).notes, "Thanks");
});
