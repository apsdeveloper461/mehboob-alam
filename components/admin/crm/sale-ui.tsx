"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import type { FormResult } from "@/app/admin/email-actions";
import {
  addPaymentAction,
  cancelPaymentAction,
  deliveredAction,
  invoiceAction,
  newProposal,
  proposalWithAgent,
  saveProposalAction,
  sendProposal,
  withdrawProposalAction,
} from "@/app/admin/sale-actions";
import { ConfirmDialog } from "@/components/blocks/actions";
import { Button } from "@/components/ui/button";
import { DateField, FormMessage, SelectField, SubmitButton, TextareaField, TextField, ZodForm } from "@/components/form";
import { deliveredSchema, newProposalSchema, NONE, paymentSchema } from "@/lib/schemas/crm";
import { MarkPaid } from "@/components/admin/documents/mark-paid";
import { ProposalStatus } from "@/components/admin/documents/proposal-list";
import type { Payment, Proposal } from "@/lib/crm/after-sale";
import { formatDay, formatWhen, usd } from "@/lib/crm/schema";

function Status({ state, pending }: { state: FormResult; pending: boolean }) {
  return (
    <p role="status" aria-live="polite" className={state.ok ? "text-ink-soft" : "font-semibold text-pomegranate"}>
      {pending ? "Working" : state.message}
    </p>
  );
}

function ActionButton({ run, label, solid }: { run: () => Promise<FormResult>; label: string; solid?: boolean }) {
  const [state, setState] = useState<FormResult>({});
  const [pending, start] = useTransition();
  return (
    <span className="inline-flex flex-wrap items-center gap-3">
      <Button type="button" variant={solid ? "default" : "outline"} disabled={pending} onClick={() => start(async () => setState(await run()))}>
        {label}
      </Button>
      <Status state={state} pending={pending} />
    </span>
  );
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button type="button"
 variant="outline"
 onClick={() =>
 navigator.clipboard.writeText(text).then(() => {
 setCopied(true);
 setTimeout(() => setCopied(false), 2000);
 })
 }
>
      {copied ? "Copied" : label}
    </Button>
  );
}

/* ------------------------------------------------------------ Proposals */

export function NewProposal({ leadId, packages, current }: { leadId: number; packages: string[]; current: string }) {
  return (
    <ZodForm schema={newProposalSchema} action={newProposal.bind(null, leadId)} className="flex-row flex-wrap items-end gap-3">
      <SelectField
        name="package"
        label="Start from"
        defaultValue={packages.includes(current) ? current : (packages[0] ?? NONE)}
        options={[...packages.map((p) => ({ value: p, label: p })), { value: NONE, label: "Nothing, write it myself" }]}
        className="w-auto min-w-56"
      />
      <SubmitButton pendingLabel="Writing">New proposal</SubmitButton>
      <FormMessage />
    </ZodForm>
  );
}

/** One proposal on a lead's page: where it stands, and the way to its editor. */
export function ProposalCard({ proposal, today }: { proposal: Proposal; today: string }) {
  const open = proposal.status === "draft" || proposal.status === "sent";
  return (
    <article className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-md border border-ink/10 p-4">
      <div className="min-w-0 flex-1">
        <Link href={`/admin/crm/proposals/${proposal.id}`} className="font-bold underline-offset-4 hover:underline">
          {proposal.title}
        </Link>
        <p className="text-sm text-ink-soft">
          {usd(proposal.price_usd)}
          {proposal.viewed_at ? `, opened ${formatWhen(proposal.viewed_at)}` : proposal.status === "sent" ? ", not opened yet" : ""}
          {proposal.accepted_at ? `, accepted by ${proposal.accepted_name} ${formatWhen(proposal.accepted_at)}` : ""}
        </p>
      </div>
      <ProposalStatus proposal={proposal} today={today} />
      <Button variant={proposal.status === "draft" ? "default" : "outline"} asChild>
        <Link href={`/admin/crm/proposals/${proposal.id}`}>{proposal.status === "draft" ? "Edit and send" : open ? "Open" : "See it"}</Link>
      </Button>
    </article>
  );
}

/* ------------------------------------------------------------- Payments */

const PAY_STATUS: Record<Payment["status"], string> = { planned: "Planned", invoiced: "Invoiced", paid: "Paid", cancelled: "Cancelled" };

/**
 * A lead's or sale's payments. Each invoiced or paid one opens its invoice page. `receipt` says why
 * no receipt can be emailed when marking one paid (no address, email not set up), or null.
 */
export function PaymentRows({
  payments,
  today,
  showLead,
  receipt = null,
  tick = true,
}: {
  payments: (Payment & { lead_name?: string; lead_business?: string })[];
  today: string;
  showLead?: boolean;
  receipt?: string | null;
  /** Whether "Email them the receipt" starts ticked. */
  tick?: boolean;
}) {
  if (!payments.length) return <p className="text-ink-soft">No payments yet. They&apos;re planned when a proposal is accepted, or add one below.</p>;
  return (
    <ul className="divide-y divide-ink/10">
      {payments.map((p) => {
        const late = p.status === "invoiced" && p.due_on && p.due_on < today;
        return (
          <li key={p.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 py-3">
            <span className="min-w-[12ch] flex-1">
              {showLead && (
                <Link href={`/admin/crm/leads/${p.lead_id}`} className="block font-bold hover:underline">
                  {p.lead_name}
                  {p.lead_business ? `, ${p.lead_business}` : ""}
                </Link>
              )}
              <Link href={`/admin/crm/invoices/${p.id}`} className={`block underline-offset-4 hover:underline ${showLead ? "text-ink-soft" : "font-semibold"}`}>
                {p.invoice_no ? `${p.invoice_no}: ` : ""}
                {p.label}
              </Link>
            </span>
            <span className="font-bold tabular-nums">{usd(p.amount_usd)}</span>
            <span className={late ? "font-semibold text-pomegranate" : "text-ink-soft"}>
              {p.status === "paid" ? `Paid ${p.paid_on ? formatDay(p.paid_on) : ""}` : late ? `Late, due ${formatDay(p.due_on!)}` : p.status === "invoiced" && p.due_on ? `Due ${formatDay(p.due_on)}` : PAY_STATUS[p.status]}
              {p.status === "invoiced" && p.client_says_paid_at ? ". They say it's paid" : p.status === "invoiced" && !p.sent_at ? ". Not sent yet" : ""}
            </span>
            <span className="flex flex-wrap gap-2">
              {p.status === "invoiced" && <MarkPaid id={p.id} what={p.invoice_no ?? p.label} amount={p.amount_usd} receipt={receipt} tick={tick} />}
              {p.status === "planned" && <ActionButton run={() => invoiceAction(p.id)} label="Invoice it" />}
              {(p.status === "planned" || p.status === "invoiced") && <ActionButton run={() => cancelPaymentAction(p.id)} label="Cancel" />}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export function AddPayment({ leadId }: { leadId: number }) {
  return (
    <ZodForm schema={paymentSchema} action={addPaymentAction.bind(null, leadId)} className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr_1fr_auto] sm:items-start">
      <TextField name="label" label="For" placeholder="Care Plan, January" maxLength={200} />
      <TextField name="amount_usd" label="Amount" prefix="$" inputMode="numeric" />
      <DateField name="due_on" label="Due" optional placeholder="In your days to pay" />
      <SelectField
        name="status"
        label="Status"
        defaultValue="invoiced"
        options={[
          { value: "invoiced", label: "Invoiced" },
          { value: "planned", label: "Planned" },
        ]}
      />
      <SubmitButton variant="outline" className="sm:mt-7">
        Add
      </SubmitButton>
    </ZodForm>
  );
}

/* ------------------------------------------------------ After delivery */

/** Marks the project delivered. What happens then follows the switches in Automatic steps. */
export function Delivered({ leadId, deliveredOn, today, emailInvoices = true, asks = true }: { leadId: number; deliveredOn: string | null; today: string; emailInvoices?: boolean; asks?: boolean }) {
  const invoices = emailInvoices ? "what's left is invoiced and emailed" : "what's left is invoiced, for you to send";
  const followUps = asks ? ", and a testimonial ask (3 days), referral ask (2 weeks) and check-in (3 months) are planned" : "";
  return (
    <ZodForm schema={deliveredSchema} action={deliveredAction.bind(null, leadId)} className="gap-3">
      <p className="text-muted-foreground">
        {deliveredOn
          ? `Delivered ${formatDay(deliveredOn)}.${asks ? " Testimonial and referral asks and a 3-month check-in are planned; each waits in Approve emails." : ""}`
          : `When it goes live: ${invoices}${followUps}.`}
      </p>
      <div className="flex flex-wrap items-start gap-3">
        <DateField name="on" label="Went live on" defaultValue={deliveredOn ?? today} className="w-auto min-w-56" />
        <SubmitButton variant="outline" pendingLabel="Planning" className="mt-7">
          {deliveredOn ? "Change and plan again" : "Mark as delivered"}
        </SubmitButton>
      </div>
    </ZodForm>
  );
}

export function PersonalLinks({ prices, work, lastVisit }: { prices: string; work: string; lastVisit: string | null }) {
  return (
    <div className="space-y-3">
      <p className="text-ink-soft">Use these in emails and messages instead of the plain address. When they open one, it shows in the history{lastVisit ? `; last visit ${formatWhen(lastVisit)}` : ""}. In templates: {"{{prices_link}}"} and {"{{work_link}}"}.</p>
      <div className="flex flex-wrap gap-3">
        <CopyButton text={prices} label="Copy prices link" />
        <CopyButton text={work} label="Copy work link" />
      </div>
    </div>
  );
}
