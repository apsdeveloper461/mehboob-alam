"use client";

import Link from "next/link";
import { useActionState, useId, useState, useTransition } from "react";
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
import { inputClass } from "@/components/admin/form";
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
  const [state, action, pending] = useActionState(newProposal.bind(null, leadId), {} as FormResult);
  const id = useId();
  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      <label htmlFor={id} className="block">
        <span className="mb-1.5 block font-semibold">Start from</span>
        <select id={id} name="package" defaultValue={packages.includes(current) ? current : packages[0]} className={inputClass}>
          {packages.map((p) => (
            <option key={p}>{p}</option>
          ))}
          <option value="">Nothing, write it myself</option>
        </select>
      </label>
      <button disabled={pending} className="btn btn-solid min-h-10 py-1.5">
        New proposal
      </button>
      <Status state={state} pending={pending} />
    </form>
  );
}

export function ProposalCard({ proposal, url, agents }: { proposal: Proposal; url: string; agents: boolean }) {
  const [state, action, pending] = useActionState(saveProposalAction.bind(null, proposal.id), {} as FormResult);
  const locked = proposal.status === "accepted" || proposal.status === "withdrawn";
  const ids = { title: useId(), intro: useId(), scope: useId(), price: useId(), time: useId(), plan: useId(), until: useId() };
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
        <form key={proposal.updated_at} action={action} className="space-y-3">
          <label htmlFor={ids.title} className="block font-semibold">
            Title
          </label>
          <input id={ids.title} name="title" defaultValue={proposal.title} className={inputClass} />
          <label htmlFor={ids.intro} className="block font-semibold">
            Opening paragraph
          </label>
          <textarea id={ids.intro} name="intro" rows={4} defaultValue={proposal.intro} className={`${inputClass} resize-y`} />
          <label htmlFor={ids.scope} className="block font-semibold">
            What they get <span className="font-normal text-ink-soft">(one per line)</span>
          </label>
          <textarea id={ids.scope} name="scope" rows={Math.max(4, proposal.scope.length + 1)} defaultValue={proposal.scope.join("\n")} className={`${inputClass} resize-y`} />
          <div className="grid gap-3 sm:grid-cols-2">
            <label htmlFor={ids.price} className="block">
              <span className="mb-1.5 block font-semibold">Price in USD</span>
              <input id={ids.price} name="price_usd" inputMode="numeric" defaultValue={proposal.price_usd} className={inputClass} />
            </label>
            <label htmlFor={ids.time} className="block">
              <span className="mb-1.5 block font-semibold">Ready in</span>
              <input id={ids.time} name="timeline" defaultValue={proposal.timeline} className={inputClass} />
            </label>
            <label htmlFor={ids.plan} className="block">
              <span className="mb-1.5 block font-semibold">Payments</span>
              <select id={ids.plan} name="payment_plan" defaultValue={proposal.payment_plan} className={inputClass}>
                {PLANS.map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label htmlFor={ids.until} className="block">
              <span className="mb-1.5 block font-semibold">Open until</span>
              <input id={ids.until} name="valid_until" type="date" defaultValue={proposal.valid_until ?? ""} className={inputClass} />
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button disabled={pending} className="btn min-h-10 py-1.5">
              Save
            </button>
            <Status state={state} pending={pending} />
          </div>
        </form>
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
        {(proposal.status === "sent" || proposal.status === "draft") && <ActionButton run={() => withdrawProposalAction(proposal.id)} label="Withdraw" />}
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
  const [state, action, pending] = useActionState(addPaymentAction.bind(null, leadId), {} as FormResult);
  const ids = { label: useId(), amount: useId(), due: useId(), status: useId() };
  return (
    <form key={state.ok ? state.stamp : "form"} action={action} className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr_1fr_auto] sm:items-end">
      <label htmlFor={ids.label} className="block">
        <span className="mb-1.5 block font-semibold">For</span>
        <input id={ids.label} name="label" placeholder="Care Plan, January" className={inputClass} />
      </label>
      <label htmlFor={ids.amount} className="block">
        <span className="mb-1.5 block font-semibold">USD</span>
        <input id={ids.amount} name="amount_usd" inputMode="numeric" className={inputClass} />
      </label>
      <label htmlFor={ids.due} className="block">
        <span className="mb-1.5 block font-semibold">Due</span>
        <input id={ids.due} name="due_on" type="date" className={inputClass} />
      </label>
      <label htmlFor={ids.status} className="block">
        <span className="mb-1.5 block font-semibold">Status</span>
        <select id={ids.status} name="status" defaultValue="invoiced" className={inputClass}>
          <option value="invoiced">Invoiced</option>
          <option value="planned">Planned</option>
        </select>
      </label>
      <button disabled={pending} className="btn min-h-10 py-1.5">
        Add
      </button>
      <span className="sm:col-span-5">
        <Status state={state} pending={pending} />
      </span>
    </form>
  );
}

/* ------------------------------------------------------ After delivery */

export function Delivered({ leadId, deliveredOn, today }: { leadId: number; deliveredOn: string | null; today: string }) {
  const [state, action, pending] = useActionState(deliveredAction.bind(null, leadId), {} as FormResult);
  const id = useId();
  return (
    <form action={action} className="space-y-3">
      <p className="text-ink-soft">
        {deliveredOn
          ? `Delivered ${formatDay(deliveredOn)}. Testimonial and referral asks and a 3-month check-in are planned; each waits in Approve emails.`
          : "When it goes live: what's left is invoiced, and a testimonial ask (3 days), referral ask (2 weeks) and check-in (3 months) are planned."}
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <label htmlFor={id} className="block">
          <span className="mb-1.5 block font-semibold">Went live on</span>
          <input id={id} name="on" type="date" defaultValue={deliveredOn ?? today} className={inputClass} />
        </label>
        <button disabled={pending} className="btn min-h-10 py-1.5">
          {deliveredOn ? "Change and plan again" : "Mark as delivered"}
        </button>
      </div>
      <Status state={state} pending={pending} />
    </form>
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
