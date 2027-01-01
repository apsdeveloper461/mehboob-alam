// Checks the report dates, the funnel and the CSV files against worked examples: npm run test:reports
import assert from "node:assert/strict";
import { test } from "node:test";
import { csvCell, toCsv } from "../lib/reports/csv.ts";
import { funnel, furthest } from "../lib/reports/funnel.ts";
import { addMonths, buckets, change, costCharges, parseRange, rangeSearch, spanLabel } from "../lib/reports/range.ts";

test("this month runs from the 1st to today, against last month up to the same day", () => {
  const r = parseRange({}, "2027-03-15");
  assert.equal(r.range, "month");
  assert.deepEqual([r.from, r.to], ["2027-03-01", "2027-03-15"]);
  assert.deepEqual(r.before, { from: "2027-02-01", to: "2027-02-15" });
  assert.equal(r.step, "day");
  assert.equal(r.compare, false);
});

test("the 31st against a shorter month stays inside that month", () => {
  assert.equal(addMonths("2027-03-31", -1), "2027-02-28");
  assert.equal(addMonths("2028-03-31", -1), "2028-02-29");
  assert.deepEqual(parseRange({}, "2027-03-31").before, { from: "2027-02-01", to: "2027-02-28" });
});

test("last month, three months and the year", () => {
  const last = parseRange({ range: "last_month" }, "2027-01-10");
  assert.deepEqual([last.from, last.to, last.before.from, last.before.to], ["2026-12-01", "2026-12-31", "2026-11-01", "2026-11-30"]);
  assert.equal(last.label, "December 2026");
  const three = parseRange({ range: "3m", compare: "1" }, "2027-03-15");
  assert.deepEqual([three.from, three.to], ["2027-01-01", "2027-03-15"]);
  assert.equal(three.step, "month");
  assert.equal(three.compare, true);
  const year = parseRange({ range: "year" }, "2027-03-15");
  assert.deepEqual([year.from, year.before.from, year.before.to], ["2027-01-01", "2026-01-01", "2026-03-15"]);
});

test("chosen dates: put in order, kept up to today, compared with as many days before", () => {
  const r = parseRange({ range: "custom", from: "2027-03-20", to: "2027-03-10" }, "2027-03-15");
  assert.deepEqual([r.from, r.to], ["2027-03-10", "2027-03-15"]);
  assert.deepEqual(r.before, { from: "2027-03-04", to: "2027-03-09" });
  assert.equal(parseRange({ range: "custom", from: "nope" }, "2027-03-15").range, "month");
  assert.equal(rangeSearch(r, { stream: "website" }), "?range=custom&from=2027-03-10&to=2027-03-15&stream=website");
  assert.equal(rangeSearch(parseRange({}, "2027-03-15")), "");
});

test("labels and chart steps", () => {
  assert.equal(spanLabel({ from: "2027-03-01", to: "2027-03-15" }), "1–15 Mar 2027");
  assert.equal(spanLabel({ from: "2026-12-20", to: "2027-01-05" }), "20 Dec 2026 – 5 Jan 2027");
  assert.equal(buckets({ from: "2027-03-01", to: "2027-03-15" }, "day").length, 15);
  assert.deepEqual(
    buckets({ from: "2026-11-10", to: "2027-01-05" }, "month").map((b) => b.short),
    ["Nov 26", "Dec 26", "Jan"],
  );
});

test("business costs: once, and monthly on the day they started until they ended", () => {
  const span = { from: "2027-03-01", to: "2027-03-31" };
  assert.deepEqual(costCharges({ repeats: "once", started_on: "2027-03-05", ended_on: null }, span, "2027-03-31"), ["2027-03-05"]);
  assert.deepEqual(costCharges({ repeats: "once", started_on: "2027-02-05", ended_on: null }, span, "2027-03-31"), []);
  assert.deepEqual(costCharges({ repeats: "monthly", started_on: "2026-01-31", ended_on: null }, span, "2027-03-31"), ["2027-03-31"]);
  assert.deepEqual(costCharges({ repeats: "monthly", started_on: "2026-01-31", ended_on: null }, { from: "2027-02-01", to: "2027-02-28" }, "2027-03-31"), ["2027-02-28"]);
  // Not charged yet today, not after it ended.
  assert.deepEqual(costCharges({ repeats: "monthly", started_on: "2026-01-20", ended_on: null }, span, "2027-03-15"), []);
  assert.deepEqual(costCharges({ repeats: "monthly", started_on: "2026-01-10", ended_on: "2027-02-20" }, span, "2027-03-31"), []);
  const year = { from: "2027-01-01", to: "2027-12-31" };
  assert.equal(costCharges({ repeats: "monthly", started_on: "2026-06-15", ended_on: null }, year, "2027-12-31").length, 12);
});

test("change against the period before", () => {
  assert.deepEqual(change(150, 100), { value: "+50%", direction: "up", goodWhen: "up", label: "vs the period before" });
  assert.equal(change(0, 0).value, "No change");
  assert.equal(change(5, 0).value, "New");
  assert.equal(change(80, 100, "down").direction, "down");
});

test("the funnel counts a lost lead at the furthest step it reached", () => {
  assert.equal(furthest("lost", ["contacted", "replied", "call_booked", "lost"]), 3);
  assert.equal(furthest("contacted", ["replied", "contacted"]), 2);
  const f = funnel([
    { stage: "new", history: [], created_at: "2027-03-01T10:00:00Z", won_at: null },
    { stage: "contacted", history: ["contacted"], created_at: "2027-03-01T10:00:00Z", won_at: null },
    { stage: "lost", history: ["contacted", "replied", "call_booked", "lost"], created_at: "2027-03-02T10:00:00Z", won_at: null },
    { stage: "won", history: ["contacted", "replied", "call_booked", "proposal_sent", "won"], created_at: "2027-03-01T00:00:00Z", won_at: "2027-03-11T00:00:00Z" },
  ]);
  assert.deepEqual(
    f.steps.map((s) => s.reached),
    [4, 3, 2, 2, 1, 1],
  );
  assert.equal(f.steps[1].fromPrevious, 0.75);
  assert.equal(f.steps[4].fromPrevious, 0.5);
  assert.deepEqual([f.won, f.lost, f.open, f.winRate, f.avgDaysToWin], [1, 1, 2, 0.25, 10]);
  assert.equal(funnel([]).winRate, null);
});

test("CSV keeps numbers as numbers and formulas as text", () => {
  const csv = toCsv(
    [
      { key: "name", label: "Name" },
      { key: "sold", label: "Sold", kind: "money" },
      { key: "rate", label: "Win rate", kind: "percent" },
    ],
    [
      { name: "=HYPERLINK(\"x\")", sold: 150050, rate: 0.4167 },
      { name: "Smith, Jones", sold: 0, rate: null },
    ],
  );
  assert.equal(csv, 'Name,Sold ($),Win rate (%)\r\n"\'=HYPERLINK(""x"")",1500.50,41.7\r\n"Smith, Jones",0.00,');
  assert.equal(csvCell("-5"), "'-5");
  assert.equal(csvCell("@sum"), "'@sum");
  assert.equal(csvCell(12, "count"), "12");
});
