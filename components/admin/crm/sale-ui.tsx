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
  paidAction,
  proposalWithAgent,
  saveProposalAction,
  sendProposal,
  withdrawProposalAction,
} from "@/app/admin/sale-actions";
import { ConfirmDialog } from "@/components/blocks/actions";
import { Button } from "@/components/ui/button";
import { DateField, FormMessage, SelectField, SubmitButton, TextareaField, TextField, ZodForm } from "@/components/form";
import { deliveredSchema, newProposalSchema, NONE, paymentSchema, proposalFormSchema } from "@/lib/schemas/crm";
import type { Payment, PaymentPlan, Proposal } from "@/lib/crm/after-sale";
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
      <button type="button" disabled={pending} onClick={() => start(async () => setState(await run()))} className={`btn ${solid ? "btn-solid" : ""} min-h-10 py-1.5`}>
        {label}
      </button>
      <Status state={state} pending={pending} />
    </span>
  );
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="btn min-h-10 py-1.5"
      onClick={() =>
        navigator.clipboard.writeText(text).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        })
      }
    >
      {copied ? "Copied" : label}
    </button>
  );
}

/* ------------------------------------------------------------ Proposals */

const STATUS: Record<Proposal["status"], string> = { draft: "Draft", sent: "Sent", accepted: "Accepted", declined: "Declined", withdrawn: "Withdrawn" };
const PLANS: [PaymentPlan, string][] = [
  ["half", "Half to start, half on delivery"],
  ["thirds", "Three equal parts"],
  ["full", "In full to start"],
];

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
    </ZodForm>
  );
}

export function ProposalCard({ proposal, url, agents }: { proposal: Proposal; url: string; agents: boolean }) {
  const locked = proposal.status === "accepted" || proposal.status === "withdrawn";
  return (
    <article className="rounded-md border border-ink/10 p-4">
      <header className="mb-4 flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h3 className="text-lg font-bold">{proposal.title}</h3>
        <span className="font-semibold">{STATUS[proposal.status]}</span>
        <span className="text-sm text-ink-soft">
          {usd(proposal.price_usd)}
          {proposal.viewed_at ? `, opened ${formatWhen(proposal.viewed_at)}` : proposal.status === "sent" ? ", not opened yet" : ""}
          {proposal.accepted_at ? `, accepted by ${proposal.accepted_name} ${formatWhen(proposal.accepted_at)}` : ""}
        </span>
      </header>
      {locked ? (
        <p className="text-ink-soft">{proposal.status === "accepted" ? "Accepted proposals stay as they were accepted." : "Withdrawn: the link no longer opens."}</p>
      ) : (
        <ZodForm key={proposal.updated_at} schema={proposalFormSchema} action={saveProposalAction.bind(null, proposal.id)} className="gap-3">
          <TextField name="title" label="Title" defaultValue={proposal.title} maxLength={200} />
          <TextareaField name="intro" label="Opening paragraph" optional rows={4} defaultValue={proposal.intro} maxLength={4000} />
          <TextareaField name="scope" label="What they get" description="One per line." counter={false} rows={Math.max(4, proposal.scope.length + 1)} defaultValue={proposal.scope.join("\n")} />
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField name="price_usd" label="Price" prefix="$" suffix="USD" inputMode="numeric" defaultValue={String(proposal.price_usd)} />
            <TextField name="timeline" label="Ready in" optional defaultValue={proposal.timeline} maxLength={200} />
            <SelectField name="payment_plan" label="Payments" defaultValue={proposal.payment_plan} options={PLANS.map(([value, label]) => ({ value, label }))} />
            <DateField name="valid_until" label="Open until" optional defaultValue={proposal.valid_until ?? ""} />
          </div>
          <SubmitButton variant="outline" pendingLabel="Saving" className="self-start">
            Save
          </SubmitButton>
          <FormMessage />
        </ZodForm>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-ink/10 pt-4">
        {proposal.status !== "withdrawn" && (
          <a href={url} target="_blank" rel="noopener" className="link font-semibold">
            Open the page
          </a>
        )}
        {proposal.status !== "withdrawn" && proposal.status !== "draft" && <CopyButton text={url} label="Copy the link" />}
        {!locked && agents && <ActionButton run={() => proposalWithAgent(proposal.id)} label="Rewrite with the agent" />}
        {proposal.status === "draft" && <ActionButton run={() => sendProposal(proposal.id)} label="Mark as sent" solid />}
        {(proposal.status === "sent" || proposal.status === "draft") && (
          <ConfirmDialog
            trigger={
              <Button type="button" variant="ghost" className="text-destructive">
                Withdraw
              </Button>
            }
            title={`Withdraw "${proposal.title}"?`}
            description="The link stops opening for them. This can't be undone; write a new proposal to offer it again."
            confirmLabel="Withdraw proposal"
            onConfirm={() => withdrawProposalAction(proposal.id)}
          />
        )}
      </div>
      {proposal.status === "draft" && <p className="mt-3 text-sm text-ink-soft">Drafts don&apos;t open for anyone else. Mark it as sent, then copy the link into an email.</p>}
    </article>
  );
}

/* ------------------------------------------------------------- Payments */

const PAY_STATUS: Record<Payment["status"], string> = { planned: "Planned", invoiced: "Invoiced", paid: "Paid", cancelled: "Cancelled" };

export function PaymentRows({ payments, today, showLead }: { payments: (Payment & { lead_name?: string; lead_business?: string })[]; today: string; showLead?: boolean }) {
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
              <span className={showLead ? "text-ink-soft" : "font-semibold"}>{p.label}</span>
            </span>
            <span className="font-bold tabular-nums">{usd(p.amount_usd)}</span>
            <span className={late ? "font-semibold text-pomegranate" : "text-ink-soft"}>
              {p.status === "paid" ? `Paid ${p.paid_on ? formatDay(p.paid_on) : ""}` : late ? `Late, due ${formatDay(p.due_on!)}` : p.status === "invoiced" && p.due_on ? `Due ${formatDay(p.due_on)}` : PAY_STATUS[p.status]}
            </span>
            <span className="flex flex-wrap gap-2">
              {p.status === "invoiced" && <ActionButton run={() => paidAction(p.id)} label="Paid" solid />}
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
      <DateField name="due_on" label="Due" optional />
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

export function Delivered({ leadId, deliveredOn, today }: { leadId: number; deliveredOn: string | null; today: string }) {
  return (
    <ZodForm schema={deliveredSchema} action={deliveredAction.bind(null, leadId)} className="gap-3">
      <p className="text-muted-foreground">
        {deliveredOn
          ? `Delivered ${formatDay(deliveredOn)}. Testimonial and referral asks and a 3-month check-in are planned; each waits in Approve emails.`
          : "When it goes live: what's left is invoiced, and a testimonial ask (3 days), referral ask (2 weeks) and check-in (3 months) are planned."}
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
