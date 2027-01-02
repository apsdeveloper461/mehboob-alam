import assert from "node:assert/strict";
import { test } from "node:test";
import { siteKey } from "../lib/crm/finder-parse.ts";
import { knownLead, leadFields, partnerBreakdown, paymentState, phoneKey, projectStatus } from "../lib/portal/view.ts";

test("phone numbers match across formats", () => {
  assert.equal(phoneKey("+44 7700 900123"), phoneKey("07700 900123"));
  assert.equal(phoneKey("0300 1234567"), phoneKey("+92 300 1234567"));
  assert.equal(phoneKey("12345"), "", "too short to trust");
  assert.equal(phoneKey(""), "");
});

test("a partner's lead is matched by email, phone or website", () => {
  const existing = [
    { id: 1, email: "Sara@Clinic.com", phone: "", link: "" },
    { id: 2, email: "", phone: "+44 7700 900123", link: "" },
    { id: 3, email: "", phone: "", link: "https://www.bright-dental.co.uk/" },
    { id: 4, email: "", phone: "", link: "https://facebook.com/acme" },
  ];
  const find = (c: { email?: string; phone?: string; link?: string }) => knownLead({ email: "", phone: "", link: "", ...c }, existing, siteKey)?.id ?? null;
  assert.equal(find({ email: " sara@clinic.com " }), 1);
  assert.equal(find({ phone: "07700 900123" }), 2);
  assert.equal(find({ link: "https://bright-dental.co.uk/contact" }), 3);
  assert.equal(find({ link: "https://facebook.com/acme" }), 4);
  assert.equal(find({ link: "https://facebook.com/other" }), null, "shared hosts match on the page, not the host");
  assert.equal(find({ email: "new@person.com", phone: "123" }), null);
});

test("a partner sees roles, not names, for everyone else on a sale", () => {
  const b = {
    price: 150000,
    lines: [],
    fees: 0,
    taxes: 0,
    costs: 0,
    work: [{ id: 11, label: "Ali Khan", detail: "Did the work", rule: { type: "fixed", amount_cents: 30000 }, is_cost: true, amount: 30000 }],
    workTotal: 30000,
    net: 120000,
    commissions: [
      { id: 12, label: "Sara Partner", detail: "Brought the client", rule: { type: "fixed", amount_cents: 6000 }, is_cost: false, amount: 6000 },
      { id: 13, label: "Omar Sales", detail: "Closed the sale", rule: { type: "fixed", amount_cents: 12000 }, is_cost: false, amount: 12000 },
    ],
    commissionTotal: 18000,
    yours: 102000,
    margin: 0.68,
  } as never;
  const shares = [
    { id: 11, person_id: 5, role: "developer", job_title: "Designer" },
    { id: 12, person_id: 7, role: "partner", job_title: "" },
    { id: 13, person_id: 9, role: "salesperson", job_title: "" },
  ];
  const seen = partnerBreakdown(b, shares, new Set([7]));
  assert.deepEqual(
    seen.work.map((s) => s.label),
    ["Designer"],
  );
  assert.deepEqual(
    seen.commissions.map((s) => s.label),
    ["You", "Salesperson"],
  );
  assert.equal(seen.yours, 102000, "the numbers stay the same");
  assert.ok(!JSON.stringify(seen).includes("Ali Khan") && !JSON.stringify(seen).includes("Omar Sales"), "no other names leak");
});

test("a client's project status", () => {
  assert.equal(projectStatus(null, []).label, "Starting soon");
  assert.equal(projectStatus(null, ["todo", "in_progress"]).label, "In progress");
  assert.equal(projectStatus(null, ["delivered", "delivered"]).label, "Being checked before delivery");
  assert.equal(projectStatus("2027-01-10", ["todo"]).label, "Delivered");
});

test("a client's payments read plainly", () => {
  const today = "2027-01-10";
  assert.equal(paymentState({ status: "paid", due_on: null, paid_on: "2027-01-02" }, today).label, "Paid 2027-01-02");
  assert.equal(paymentState({ status: "invoiced", due_on: "2027-01-05", paid_on: null }, today).tone, "danger");
  assert.equal(paymentState({ status: "invoiced", due_on: "2027-01-15", paid_on: null }, today).label, "Due 2027-01-15");
  assert.equal(paymentState({ status: "planned", due_on: null, paid_on: null }, today).label, "Later");
  assert.equal(paymentState({ status: "invoiced", due_on: "2027-01-05", paid_on: null, client_says_paid_at: "2027-01-06T10:00:00Z" }, today).label, "Checking your payment", "once they say they've paid, it isn't late for them");
});

test("a partner's CRM fields are read whatever they're called", () => {
  assert.deepEqual(
    leadFields({ "First Name": "Jane", last_name: "Smith", Company: "Smith Dental", Email: "jane@smith.com", phone_number: 447700900123, Website: "smith.com", Notes: "Wants booking" }),
    {
      name: "Jane Smith",
      business: "Smith Dental",
      email: "jane@smith.com",
      phone: "447700900123",
      link: "smith.com",
      country: "",
      note: "Wants booking",
    },
  );
  assert.equal(leadFields({ company: "Only A Company", email: "a@b.co" }).name, "Only A Company");
  assert.equal(leadFields({ name: { nested: true }, email: ["x"] }).email, "");
});
