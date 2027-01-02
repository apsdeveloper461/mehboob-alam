// Checks the money maths against worked examples: npm run test:money
import assert from "node:assert/strict";
import { test } from "node:test";
import { balance, breakdown, describeRule, lineAmount, money, owedSoFar, payoutCovers, shareAmount, shareOwed, ZERO_RULE, type MoneyLine, type Rule } from "../lib/crm/money.ts";

const pct = (kind: MoneyLine["kind"], label: string, p: number): MoneyLine => ({ kind, label, percent_bp: Math.round(p * 100), amount_cents: null });
const fixed = (kind: MoneyLine["kind"], label: string, dollars: number): MoneyLine => ({ kind, label, percent_bp: null, amount_cents: Math.round(dollars * 100) });

/** Your partner: under $1,000 → 10%, $1,000 or more → 5%; the step is picked by the sale price. */
const partner = (paidOn: "price" | "net"): Rule => ({
  type: "percent",
  condition_on: "price",
  paid_on: paidOn,
  steps: [
    { min_cents: 0, max_cents: 100_000, percent_bp: 1000 },
    { min_cents: 100_000, max_cents: null, percent_bp: 500 },
  ],
});
const salesperson: Rule = { type: "percent", condition_on: "price", paid_on: "net", steps: [{ min_cents: 0, max_cents: null, percent_bp: 1000 }] };
const standardLines = [pct("transaction_fee", "Payoneer", 3), pct("withdrawal_fee", "Withdrawal", 1), pct("government_tax", "Tax", 1), fixed("project_cost", "Hosting", 20)];

test("the $1,500 sale in the plan: partner, salesperson and a developer", () => {
  const b = breakdown(150_000, standardLines, [
    { label: "Developer", rule: { type: "fixed", amount_cents: 30_000 }, is_cost: true },
    { label: "Partner", rule: partner("net"), is_cost: false },
    { label: "Salesperson", rule: salesperson, is_cost: false },
  ]);
  assert.equal(b.fees, 6_000);
  assert.equal(b.taxes, 1_500);
  assert.equal(b.costs, 2_000);
  assert.equal(b.workTotal, 30_000);
  assert.equal(b.net, 110_500);
  assert.deepEqual(b.commissions.map((c) => c.amount), [5_525, 11_050]);
  assert.equal(b.yours, 93_925);
  assert.equal(money(b.yours), "$939.25");
});

test("partner paid on the sale price instead of net profit", () => {
  assert.equal(shareAmount(partner("price"), 150_000, 110_500), 7_500);
});

test("the $800 partner sale: 10% step, on net or on price", () => {
  const b = breakdown(80_000, [pct("transaction_fee", "Payoneer", 3), pct("withdrawal_fee", "Withdrawal", 1), pct("government_tax", "Tax", 1), fixed("project_cost", "Costs", 50)], [{ label: "Partner", rule: partner("net"), is_cost: false }]);
  assert.equal(b.net, 71_000);
  assert.equal(b.commissionTotal, 7_100);
  assert.equal(b.yours, 63_900);
  assert.equal(shareAmount(partner("price"), 80_000, 71_000), 8_000);
});

test("a $200 sale you closed alone has no commission", () => {
  const b = breakdown(20_000, [pct("transaction_fee", "Payoneer", 3), pct("government_tax", "Tax", 1)]);
  assert.equal(b.net, 19_200);
  assert.equal(b.yours, 19_200);
  assert.equal(b.commissions.length, 0);
});

test("a sale of exactly $1,000 falls in the $1,000-or-more step", () => {
  assert.equal(shareAmount(partner("price"), 100_000, 90_000), 5_000);
  assert.equal(shareAmount(partner("price"), 99_999, 90_000), 10_000);
});

test("a Fiverr sale: the platform fee comes off first", () => {
  const b = breakdown(50_000, [pct("platform_fee", "Fiverr", 20), pct("withdrawal_fee", "Withdrawal", 2)]);
  assert.equal(b.fees, 11_000);
  assert.equal(b.net, 39_000);
});

test("a developer paid a fixed amount or a percentage of the sale", () => {
  const byPercent = breakdown(100_000, [], [{ label: "Developer", rule: { type: "percent", condition_on: "price", paid_on: "price", steps: [{ min_cents: 0, max_cents: null, percent_bp: 2500 }] }, is_cost: true }]);
  assert.equal(byPercent.workTotal, 25_000);
  assert.equal(byPercent.net, 75_000);
  const byFixed = breakdown(100_000, [], [{ label: "Developer", rule: { type: "fixed", amount_cents: 30_000 }, is_cost: true }]);
  assert.equal(byFixed.net, 70_000);
});

test("a share changed by hand on the sale keeps that amount", () => {
  const b = breakdown(100_000, [], [{ label: "Partner", rule: partner("net"), is_cost: false, amount_cents: 12_345 }]);
  assert.equal(b.commissionTotal, 12_345);
});

test("commission is owed in step with the client's payments", () => {
  assert.equal(owedSoFar(5_525, 75_000, 150_000), 2_763);
  assert.equal(owedSoFar(5_525, 150_000, 150_000), 5_525);
  assert.equal(owedSoFar(5_525, 200_000, 150_000), 5_525);
  assert.equal(owedSoFar(5_525, 0, 150_000), 0);
});

test("a sale that loses money shows it and pays no percentage commission", () => {
  const b = breakdown(10_000, [fixed("project_cost", "Ads", 150)], [{ label: "Partner", rule: partner("net"), is_cost: false }]);
  assert.equal(b.net, -5_000);
  assert.equal(b.commissionTotal, 0);
  assert.equal(money(b.yours), "−$50");
});

test("percentages round to the nearest cent", () => {
  assert.equal(lineAmount({ percent_bp: 275, amount_cents: null }, 33_333), 917);
});

test("developer pay is owed only once the work is delivered", () => {
  assert.equal(shareOwed(30_000, "on_delivery", "in_progress", 150_000, 150_000), 0);
  assert.equal(shareOwed(30_000, "on_delivery", "delivered", 0, 150_000), 30_000);
  assert.equal(shareOwed(11_050, "as_client_pays", "todo", 75_000, 150_000), 5_525);
});

test("a person's balance: earned, owed now, paid, and still to come", () => {
  const b = balance(
    [
      { amount: 11_050, owed: 5_525 },
      { amount: 7_100, owed: 7_100 },
    ],
    [5_000],
  );
  assert.deepEqual(b, { earned: 18_150, owed: 12_625, paid: 5_000, toPay: 7_625, ahead: 0, toCome: 5_525 });
  assert.equal(balance([{ amount: 1_000, owed: 0 }], [2_000]).ahead, 2_000);
});

test("rules in plain words", () => {
  assert.equal(describeRule(partner("net")), "10% of net profit when the sale price is under $1,000, then 5% from $1,000");
  assert.equal(describeRule(salesperson), "10% of net profit");
  assert.equal(describeRule({ type: "fixed", amount_cents: 30_000 }), "$300 per sale");
  assert.equal(describeRule(ZERO_RULE), "Nothing yet, no pay rule was set");
  assert.equal(describeRule(null), "No rule set");
});

test("what a payout pays for: oldest owed first, after earlier payouts, the rest ahead", () => {
  const owed = [
    { label: "Clinic website: brought the client", owed: 30_000 },
    { label: "Booking app: brought the client", owed: 20_000 },
    { label: "Shop: brought the client", owed: 10_000 },
  ];
  // Nothing paid yet: $450 covers the first sale and half the second.
  assert.deepEqual(payoutCovers(owed, 0, 45_000), {
    covers: [
      { label: "Clinic website: brought the client", cents: 30_000 },
      { label: "Booking app: brought the client", cents: 15_000 },
    ],
    ahead: 0,
  });
  // $450 paid before: the next $200 covers the rest of the second sale and half the third.
  assert.deepEqual(payoutCovers(owed, 45_000, 20_000).covers, [
    { label: "Booking app: brought the client", cents: 5_000 },
    { label: "Shop: brought the client", cents: 10_000 },
  ]);
  assert.equal(payoutCovers(owed, 45_000, 20_000).ahead, 5_000, "paying past what's owed is paid ahead");
  // Everything already paid: all of it is ahead.
  assert.deepEqual(payoutCovers(owed, 60_000, 1_000), { covers: [], ahead: 1_000 });
  assert.deepEqual(payoutCovers([], 0, 2_500), { covers: [], ahead: 2_500 });
  // Two shares on the same sale and part are one line.
  assert.deepEqual(payoutCovers([{ label: "A", owed: 100 }, { label: "A", owed: 100 }], 0, 150).covers, [{ label: "A", cents: 150 }]);
  // Nothing owed on a share (work not delivered yet) is skipped.
  assert.deepEqual(payoutCovers([{ label: "Not yet", owed: 0 }, { label: "Owed", owed: 500 }], 0, 500).covers, [{ label: "Owed", cents: 500 }]);
});
