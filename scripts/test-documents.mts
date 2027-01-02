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
const { proposalModel, paymentParts, proposalState, pdfPages } = await import("../lib/documents/model.ts");
const { readTemplates, TEMPLATES, TEMPLATE_KEYS, sampleProposal, sampleValues, SAMPLE_CLIENT } = await import("../lib/documents/kinds.ts");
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
