"use client";

import { PencilIcon, PlusIcon, RefreshCwIcon, Trash2Icon, UserPlusIcon, UsersRoundIcon, WalletIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import {
  addPayoutAction,
  addShareAction,
  deletePayoutAction,
  deletePersonAction,
  deleteShareAction,
  refreshShareRuleAction,
  savePersonAction,
  savePersonRuleAction,
  saveRoleRuleAction,
  saveShareAction,
} from "@/app/admin/people-actions";
import { ActionButton, ConfirmDialog } from "@/components/blocks/actions";
import { DataTable, SortHeader, type ColumnDef } from "@/components/blocks/data-table";
import { FilterBar, NoMatches, useListFilters, type ListFilters } from "@/components/blocks/list-filters";
import { StatusBadge } from "@/components/blocks/status";
import { CheckboxField, DateField, FileField, FormMessage, RadioField, SelectField, SubmitButton, TextareaField, TextField, useZodForm, ZodForm, type Option } from "@/components/form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import {
  describeRule,
  money,
  OWED_WHEN,
  PARTS,
  partForRole,
  partLabel,
  roleLabel,
  ROLES,
  WORK_STATUSES,
  workStatusLabel,
  type Balance,
  type PaidRole,
  type Part,
  type Role,
  type Rule,
  type WorkStatus,
} from "@/lib/crm/money";
import type { Payout, Person, RoleRule } from "@/lib/crm/people";
import type { PersonShare, ShareMoney } from "@/lib/crm/sales";
import { formatDay, todayHere } from "@/lib/crm/schema";
import { addShareSchema, personRuleSchema, personSchema, recordPayoutSchema, roleRuleSchema, shareSchema } from "@/lib/schemas/people";
import { cn } from "@/lib/utils";

const NONE = "none";
const dollars = (cents: number) => (cents / 100).toFixed(cents % 100 === 0 ? 0 : 2);

/* ------------------------------------------------------------ Rule editor */

type Row = { key: number; under: string; percent: string };
type Draft = { type: "percent" | "fixed"; amount: string; rows: Row[]; condition_on: "price" | "net"; paid_on: "price" | "net" };

let rowKey = 0;
const row = (under = "", pct = ""): Row => ({ key: ++rowKey, under, percent: pct });

function draftFrom(rule: Rule | null, forWork: boolean): Draft {
  if (rule?.type === "fixed") return { type: "fixed", amount: rule.amount_cents ? dollars(rule.amount_cents) : "", rows: [row()], condition_on: "price", paid_on: forWork ? "price" : "net" };
  if (rule?.type === "percent" && rule.steps.length) {
    const steps = [...rule.steps].sort((a, b) => a.min_cents - b.min_cents);
    return { type: "percent", amount: "", rows: steps.map((s) => row(s.max_cents != null ? dollars(s.max_cents) : "", String(s.percent_bp / 100))), condition_on: rule.condition_on, paid_on: rule.paid_on };
  }
  return { type: forWork ? "fixed" : "percent", amount: "", rows: [row()], condition_on: "price", paid_on: forWork ? "price" : "net" };
}

const toNumber = (text: string) => {
  const n = Number(text.replace(/[,$%\s]/g, ""));
  return text.trim() !== "" && Number.isFinite(n) ? n : null;
};

/** The draft as a rule, for the sentence under the editor. Null while it's still incomplete. */
function previewRule(d: Draft): Rule | null {
  if (d.type === "fixed") {
    const amount = toNumber(d.amount);
    return amount == null ? null : { type: "fixed", amount_cents: Math.round(amount * 100) };
  }
  const percents = d.rows.map((r) => toNumber(r.percent));
  const limits = d.rows.slice(0, -1).map((r) => toNumber(r.under));
  if (percents.some((p) => p == null) || limits.some((l) => l == null)) return null;
  const cents = limits.map((l) => Math.round((l ?? 0) * 100));
  if (cents.some((c, i) => c <= 0 || (i > 0 && c <= cents[i - 1]))) return null;
  return { type: "percent", condition_on: d.condition_on, paid_on: d.paid_on, steps: percents.map((p, i) => ({ min_cents: i === 0 ? 0 : cents[i - 1], max_cents: i < cents.length ? cents[i] : null, percent_bp: Math.round((p ?? 0) * 100) })) };
}

const BASES: Option[] = [
  { value: "price", label: "Sale price" },
  { value: "net", label: "Net profit" },
];

/**
 * Writes a pay rule: a fixed amount, or percentage steps. Every step but the last
 * ends "under" an amount; the last covers everything above. One step applies to
 * the whole amount. Work is paid before net profit, so its percentages are of the sale price.
 */
function RuleEditor({ rule, forWork = false }: { rule: Rule | null; forWork?: boolean }) {
  const form = useZodForm();
  const [draft, setDraft] = useState(() => draftFrom(rule, forWork));
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const setRow = (key: number, patch: Partial<Row>) => setDraft((d) => ({ ...d, rows: d.rows.map((r) => (r.key === key ? { ...r, ...patch } : r)) }));
  const addStep = () => setDraft((d) => ({ ...d, rows: [...d.rows.slice(0, -1), row(), d.rows.at(-1)!] }));
  const removeStep = (key: number) => setDraft((d) => ({ ...d, rows: d.rows.filter((r) => r.key !== key) }));
  const preview = previewRule(draft);
  const by = draft.condition_on === "price" ? "Sale price" : "Net profit";
  const last = draft.rows.length - 1;
  const lastLimit = last > 0 ? toNumber(draft.rows[last - 1].under) : null;

  return (
    <div className="flex flex-col gap-5">
      <RadioField
        name="rule_type"
        label="Paid as"
        orientation="horizontal"
        value={draft.type}
        onValueChange={(type) => set({ type: type as Draft["type"] })}
        options={[
          { value: "percent", label: "A percentage" },
          { value: "fixed", label: "A fixed amount per sale" },
        ]}
      />
      {draft.type === "fixed" ? (
        <TextField name="amount" label="Amount" prefix="$" inputMode="decimal" value={draft.amount} onChange={(e) => set({ amount: e.target.value })} className="max-w-56" />
      ) : (
        <div className="flex flex-col gap-3">
          {draft.rows.map((r, i) => (
            <div key={r.key} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-start gap-3">
              {i < last ? (
                <TextField name="step_under" label={i === 0 ? `${by} under` : "Then under"} prefix="$" inputMode="decimal" value={r.under} onChange={(e) => setRow(r.key, { under: e.target.value })} error={form?.errors[`step_under.${i}`]} />
              ) : (
                <div className="flex flex-col gap-2">
                  <span className="text-sm font-medium">{last === 0 ? "Any amount" : "Above that"}</span>
                  <span className="flex h-9 items-center text-sm text-muted-foreground">{last === 0 ? "Every sale" : lastLimit != null ? `${money(Math.round(lastLimit * 100))} and up` : "Everything above"}</span>
                </div>
              )}
              <TextField name="step_percent" label="Percentage" suffix="%" inputMode="decimal" value={r.percent} onChange={(e) => setRow(r.key, { percent: e.target.value })} error={form?.errors[`step_percent.${i}`]} />
              <Button type="button" variant="ghost" size="icon" className="mt-6" aria-label="Remove this step" disabled={draft.rows.length === 1} onClick={() => removeStep(r.key)}>
                <XIcon />
              </Button>
            </div>
          ))}
          <Button type="button" variant="outline" size="sm" className="self-start" onClick={addStep}>
            <PlusIcon data-icon="inline-start" />
            Add a step
          </Button>
          {forWork ? (
            <>
              <input type="hidden" name="condition_on" value="price" />
              <input type="hidden" name="paid_on" value="price" />
              <p className="text-sm text-muted-foreground">Work is paid before net profit, so the percentage is of the sale price.</p>
            </>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField name="condition_on" label="The step is picked by" options={BASES} value={draft.condition_on} onValueChange={(v) => set({ condition_on: v as Draft["condition_on"] })} />
              <SelectField name="paid_on" label="The percentage is paid on" options={BASES} value={draft.paid_on} onValueChange={(v) => set({ paid_on: v as Draft["paid_on"] })} />
            </div>
          )}
        </div>
      )}
      <p className="rounded-lg bg-muted px-4 py-3 text-sm" aria-live="polite">
        <span className="font-medium">In words: </span>
        {preview ? describeRule(preview) : "fill in the amounts, each step ending higher than the one before, to see the rule."}
      </p>
    </div>
  );
}

/* ------------------------------------------------------------ Pay rules */

const ROLE_HINT: Record<PaidRole, string> = {
  partner: "Paid after net profit, on the sales of clients they bring.",
  salesperson: "Paid after net profit, on the sales they close.",
  developer: "A cost of the work, paid before net profit.",
};

/** The rule a role starts with, and when its pay is owed. */
export function RoleRuleForm({ role, value }: { role: PaidRole; value: RoleRule }) {
  return (
    <ZodForm schema={roleRuleSchema} action={saveRoleRuleAction.bind(null, role)} className="gap-5">
      <p className="text-sm text-muted-foreground">{ROLE_HINT[role]}</p>
      <RuleEditor rule={value.rule} forWork={role === "developer"} />
      <RadioField name="owed_when" label="They're owed their pay" defaultValue={value.owed_when} options={OWED_WHEN.map(([v, label]) => ({ value: v, label }))} />
      <SubmitButton className="self-start">Save rule</SubmitButton>
    </ZodForm>
  );
}

/** A person's pay: their role's rule, or one of their own. */
export function PersonRuleForm({ person, roleRule }: { person: Person; roleRule: RoleRule }) {
  const [mode, setMode] = useState(person.rule ? "own" : "role");
  const role = person.role as PaidRole;
  return (
    <ZodForm schema={personRuleSchema} action={savePersonRuleAction.bind(null, person.id)} className="gap-5">
      <RadioField
        name="rule_mode"
        label="Pay them by"
        value={mode}
        onValueChange={setMode}
        options={[
          { value: "role", label: `The ${roleLabel(role).toLowerCase()} rule`, description: roleRule.rule ? describeRule(roleRule.rule) : "Not set yet. Set it under Pay rules." },
          { value: "own", label: "Their own rule", description: "Replaces the role's rule for them only." },
        ]}
      />
      {mode === "own" && <RuleEditor rule={person.rule ?? roleRule.rule} forWork={role === "developer"} />}
      <SubmitButton className="self-start">Save pay rule</SubmitButton>
    </ZodForm>
  );
}

/* ---------------------------------------------------------------- People */

const ROLE_OPTIONS: Option[] = ROLES.map(([value, label, description]) => ({ value, label, description }));

/** A person's details. Platforms have a fee instead of a pay rule. */
export function PersonForm({ person, onDone }: { person?: Person; onDone?: () => void }) {
  const [role, setRole] = useState<string>(person?.role ?? "partner");
  return (
    <ZodForm schema={personSchema} action={savePersonAction.bind(null, person?.id ?? null)} onSuccess={onDone} className="gap-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField name="name" label="Name" defaultValue={person?.name ?? ""} maxLength={120} />
        <SelectField name="role" label="Role" options={ROLE_OPTIONS} value={role} onValueChange={setRole} />
        {role === "platform" ? (
          <TextField name="fee" label="Their fee" suffix="%" inputMode="decimal" defaultValue={person?.fee_bp != null ? String(person.fee_bp / 100) : ""} placeholder="20" description="Of the sale price. Added to sales of clients they bring." />
        ) : (
          <TextField name="email" label="Email" type="email" optional defaultValue={person?.email ?? ""} maxLength={200} description="For their own sign-in, once that's built." />
        )}
        <TextField name="job_title" label={role === "developer" ? "What they do" : "Title"} optional defaultValue={person?.job_title ?? ""} placeholder={role === "developer" ? "Designer, React developer" : ""} maxLength={80} />
      </div>
      <TextareaField name="note" label="Notes" optional rows={2} maxLength={2000} defaultValue={person?.note ?? ""} />
      <CheckboxField name="active" label="Active" description="Untick when you stop working with them. Their history stays." defaultChecked={person?.active ?? true} />
      <SubmitButton className="self-start">{person ? "Save" : "Add person"}</SubmitButton>
    </ZodForm>
  );
}

export function AddPersonButton() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button>
          <UserPlusIcon data-icon="inline-start" />
          Add a person
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Add a person</DialogTitle>
          <DialogDescription>A partner, salesperson, developer or helper, or a platform like Fiverr.</DialogDescription>
        </DialogHeader>
        <PersonForm />
      </DialogContent>
    </Dialog>
  );
}

export function DeletePerson({ person }: { person: Person }) {
  return (
    <ConfirmDialog
      trigger={
        <Button variant="outline">
          <Trash2Icon data-icon="inline-start" />
          Delete
        </Button>
      }
      title={`Delete ${person.name}?`}
      description="Only people with no sales and no payouts can be deleted. Leads they brought or worked stay, without them."
      confirmLabel="Delete"
      destructive
      onConfirm={() => deletePersonAction(person.id)}
    />
  );
}

/** A row of the people table. */
export type PersonRow = Pick<Person, "id" | "name" | "email" | "role" | "job_title" | "active" | "fee_bp"> & { pay: string; balance: Balance };

const ROLE_CHOICES = [
  { value: "partner", label: "Partners" },
  { value: "salesperson", label: "Salespeople" },
  { value: "developer", label: "Developers" },
  { value: "platform", label: "Platforms" },
];

/** Everyone who earns from your sales, with what they've earned and what you owe them. */
export function PeopleTable({ people }: { people: PersonRow[] }) {
  const router = useRouter();
  const columns: ColumnDef<PersonRow, unknown>[] = [
    {
      accessorKey: "name",
      header: ({ column }) => <SortHeader column={column} label="Name" />,
      cell: ({ row }) => (
        <span className="flex min-w-0 flex-col">
          <span className={cn("truncate font-semibold", !row.original.active && "text-muted-foreground")}>{row.original.name}</span>
          <span className="truncate text-sm text-muted-foreground">{[row.original.job_title, row.original.active ? "" : "Not active"].filter(Boolean).join(", ") || roleLabel(row.original.role)}</span>
        </span>
      ),
    },
    { accessorKey: "role", header: ({ column }) => <SortHeader column={column} label="Role" />, cell: ({ row }) => <Badge variant="secondary">{roleLabel(row.original.role)}</Badge> },
    { accessorKey: "pay", header: "Pay", cell: ({ row }) => <span className="line-clamp-2 max-w-72 whitespace-normal text-sm">{row.original.pay}</span> },
    { id: "earned", accessorFn: (p) => p.balance.earned, header: ({ column }) => <SortHeader column={column} label="Earned" />, cell: ({ row }) => <span className="tabular-nums">{row.original.role === "platform" ? "" : money(row.original.balance.earned)}</span> },
    {
      id: "toPay",
      accessorFn: (p) => p.balance.toPay,
      header: ({ column }) => <SortHeader column={column} label="To pay now" />,
      cell: ({ row }) => <span className={cn("tabular-nums", row.original.balance.toPay > 0 && "font-semibold")}>{row.original.role === "platform" ? "" : money(row.original.balance.toPay)}</span>,
    },
    { id: "paid", accessorFn: (p) => p.balance.paid, header: ({ column }) => <SortHeader column={column} label="Paid" />, cell: ({ row }) => <span className="tabular-nums text-muted-foreground">{row.original.role === "platform" ? "" : money(row.original.balance.paid)}</span> },
  ];
  return (
    <DataTable
      data={people}
      columns={columns}
      filters={{
        search: { placeholder: "Search people", text: (p) => `${p.name} ${p.email} ${p.job_title} ${roleLabel(p.role)}` },
        status: {
          label: "Show",
          options: [
            { value: "all", label: "Everyone" },
            { value: "active", label: "Active" },
            { value: "owed", label: "Owed money now" },
            { value: "inactive", label: "Not active" },
          ],
          initial: "all",
          test: (p, show) => show === "all" || (show === "active" ? p.active : show === "inactive" ? !p.active : p.role !== "platform" && p.balance.toPay > 0),
        },
        picks: [{ key: "role", label: "Role", anyLabel: "Any role", options: ROLE_CHOICES, test: (p, v) => p.role === v }],
      }}
      getRowId={(p) => String(p.id)}
      onRowClick={(p) => router.push(`/admin/crm/people/${p.id}`)}
      initialSorting={[{ id: "name", desc: false }]}
      empty={{ icon: UsersRoundIcon, title: "Nobody here yet", description: "Add the partners who bring you clients, your salespeople, the developers and helpers you hire, and platforms like Fiverr.", action: <AddPersonButton /> }}
      card={(p) => (
        <div className="flex flex-col gap-1">
          <span className="font-semibold">{p.name}</span>
          <span className="text-sm text-muted-foreground">{roleLabel(p.role)}</span>
          {p.role !== "platform" && <span className="tabular-nums">{money(p.balance.toPay)} to pay now</span>}
        </div>
      )}
    />
  );
}

/* ------------------------------------------------------- Their sales */

const workTone = (status: WorkStatus) => (status === "delivered" ? "success" : status === "in_progress" ? "info" : "pending");

/** A person's shares across sales: what each pays them and what's owed so far. */
export function PersonSharesTable({ shares }: { shares: PersonShare[] }) {
  const router = useRouter();
  const columns: ColumnDef<PersonShare, unknown>[] = [
    { accessorKey: "closed_on", header: ({ column }) => <SortHeader column={column} label="Closed" />, cell: ({ row }) => <span className="whitespace-nowrap">{formatDay(row.original.closed_on)}</span> },
    {
      accessorKey: "sale_title",
      header: ({ column }) => <SortHeader column={column} label="Sale" />,
      cell: ({ row }) => (
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-semibold">{row.original.sale_title}</span>
          <span className="truncate text-sm text-muted-foreground">
            {row.original.lead_name}, {money(row.original.price_cents)}
          </span>
        </span>
      ),
    },
    {
      accessorKey: "part",
      header: "What they did",
      cell: ({ row }) => (
        <span className="flex flex-col items-start gap-1">
          <span>{partLabel(row.original.part)}</span>
          {row.original.part === "work" && <StatusBadge tone={workTone(row.original.status)}>{workStatusLabel(row.original.status)}</StatusBadge>}
        </span>
      ),
    },
    { accessorKey: "amount", header: ({ column }) => <SortHeader column={column} label="Their pay" />, cell: ({ row }) => <span className="tabular-nums font-semibold">{money(row.original.amount)}</span> },
    { accessorKey: "owed", header: ({ column }) => <SortHeader column={column} label="Owed so far" />, cell: ({ row }) => <span className="tabular-nums">{money(row.original.owed)}</span> },
  ];
  return (
    <DataTable
      data={shares}
      columns={columns}
      searchText={(s) => `${s.sale_title} ${s.lead_name}`}
      searchPlaceholder="Search their sales"
      getRowId={(s) => String(s.id)}
      onRowClick={(s) => router.push(`/admin/crm/sales/${s.sale_id}`)}
      initialSorting={[{ id: "closed_on", desc: true }]}
      empty={{ icon: WalletIcon, title: "Not on any sales yet", description: "They're added to a sale when a lead they brought or worked is sold, or from the sale's page." }}
      card={(s) => (
        <div className="flex flex-col gap-1">
          <span className="font-semibold">{s.sale_title}</span>
          <span className="text-sm text-muted-foreground">
            {partLabel(s.part)} · {formatDay(s.closed_on)}
          </span>
          <span className="tabular-nums">
            {money(s.amount)}, {money(s.owed)} owed so far
          </span>
        </div>
      )}
    />
  );
}

/* --------------------------------------------------------------- Payouts */

/**
 * Records money you paid someone, with an optional proof of the transfer. It gets a numbered
 * receipt; `receipt` says why it can't be emailed (no address, email not set up), or is null.
 */
export function PayoutForm({ personId, suggested, receipt, onDone }: { personId: number; suggested: number; receipt: string | null; onDone?: () => void }) {
  return (
    <ZodForm schema={recordPayoutSchema} action={addPayoutAction.bind(null, personId)} onSuccess={onDone} className="gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField name="amount_cents" label="Amount" prefix="$" inputMode="decimal" defaultValue={suggested > 0 ? dollars(suggested) : ""} />
        <DateField name="paid_on" label="Paid on" defaultValue={todayHere()} />
        <TextField name="method" label="Paid through" optional placeholder="Bank transfer, Wise" maxLength={60} description="Shown on their receipt." />
        <TextField name="note" label="Note for you" optional maxLength={500} description="Only you see it." />
      </div>
      <FileField
        name="proof"
        label="Proof of payment"
        optional
        accept="image/jpeg,image/png,image/webp,application/pdf"
        description="A screenshot or PDF of the transfer, up to 4 MB. Crop or blur any account numbers first. Only you and they can open it."
      />
      <CheckboxField
        name="email_receipt"
        label="Email them the receipt"
        defaultChecked={!receipt}
        disabled={Boolean(receipt)}
        description={receipt ?? "Numbered, with what they were owed before and after, in your payout email's words. The receipt PDF and the proof are attached."}
      />
      <SubmitButton pendingLabel="Saving" className="self-start">
        Record payout
      </SubmitButton>
      <FormMessage />
    </ZodForm>
  );
}

export function PayoutButton({ person, toPay, receipt }: { person: Pick<Person, "id" | "name">; toPay: number; receipt: string | null }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <WalletIcon data-icon="inline-start" />
          Record payout
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Pay {person.name}</DialogTitle>
          <DialogDescription>{toPay > 0 ? `${money(toPay)} is owed to them now.` : "Nothing is owed to them right now; this counts as paid ahead."}</DialogDescription>
        </DialogHeader>
        <PayoutForm personId={person.id} suggested={toPay} receipt={receipt} onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

/** Payouts, newest first. `names` adds who each went to, for the list of everyone's. */
/** Every payout you made, to search and narrow by person and date. */
export function PayoutHistory({ payouts, names }: { payouts: Payout[]; names: Map<number, string> }) {
  const people = [...new Set(payouts.map((p) => p.person_id))].map((id) => ({ value: String(id), label: names.get(id) ?? "Someone" })).sort((a, b) => a.label.localeCompare(b.label));
  const spec: ListFilters<Payout> = {
    search: { placeholder: "Search name, receipt or method", text: (p) => `${names.get(p.person_id) ?? ""} ${p.receipt_no ?? ""} ${p.method} ${p.note}` },
    picks: people.length > 1 ? [{ key: "person", label: "Paid to", anyLabel: "Anyone", options: people, test: (p, v) => String(p.person_id) === v }] : [],
    date: { label: "Paid", of: (p) => p.paid_on },
  };
  const filters = useListFilters(spec, payouts);
  if (!payouts.length) return <p className="text-muted-foreground">No payouts yet. Use Record payout under To pay now.</p>;
  return (
    <div className="flex flex-col gap-3">
      <FilterBar spec={spec} state={filters} />
      {filters.shown.length ? <PayoutList payouts={filters.shown.slice(0, 100)} names={names} /> : <NoMatches onClear={filters.clear} />}
    </div>
  );
}

export function PayoutList({ payouts, names }: { payouts: Payout[]; names?: Map<number, string> }) {
  if (!payouts.length) return <p className="text-muted-foreground">No payouts yet.</p>;
  return (
    <ul className="flex flex-col divide-y">
      {payouts.map((p) => (
        <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5">
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="font-medium">
              <Link href={`/admin/crm/payouts/${p.id}`} className="hover:underline">
                {names ? `${names.get(p.person_id) ?? "Someone"}${p.receipt_no ? `, ${p.receipt_no}` : ""}` : (p.receipt_no ?? formatDay(p.paid_on))}
              </Link>
            </span>
            <span className="text-sm text-muted-foreground">
              {[p.receipt_no || names ? formatDay(p.paid_on) : "", p.method, p.note, p.sent_at ? "receipt emailed" : "receipt not emailed"].filter(Boolean).join(", ")}
            </span>
          </span>
          <span className="tabular-nums font-semibold">{money(p.amount_cents)}</span>
          <ConfirmDialog
            trigger={
              <Button size="icon" variant="ghost" aria-label={`Remove the ${money(p.amount_cents)} payout`}>
                <Trash2Icon />
              </Button>
            }
            title={`Remove the ${money(p.amount_cents)} payout?`}
            description={`Only if it was recorded by mistake. What you owe them goes back up by this amount${p.receipt_no ? `, their receipt link stops working, and ${p.receipt_no} isn't used again` : ""}.`}
            confirmLabel="Remove"
            destructive
            onConfirm={() => deletePayoutAction(p.id)}
          />
        </li>
      ))}
    </ul>
  );
}

/* ----------------------------------------------------- People on a sale */

/** Someone who can be put on a sale. */
export type SalePerson = Pick<Person, "id" | "name" | "role" | "active">;

function EditShare({ share }: { share: ShareMoney }) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<string>(share.status);
  const name = share.person?.name ?? "Someone";
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="icon" variant="ghost" aria-label={`Change ${name}'s share`}>
          <PencilIcon />
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {name}: {partLabel(share.part).toLowerCase()}
          </DialogTitle>
          <DialogDescription>By their rule: {describeRule(share.rule)}.</DialogDescription>
        </DialogHeader>
        <ZodForm schema={shareSchema} action={saveShareAction.bind(null, share.id)} onSuccess={() => setOpen(false)} className="gap-4">
          <TextField name="amount_cents" label="Amount for this sale" prefix="$" inputMode="decimal" optional defaultValue={share.amount_cents != null ? dollars(share.amount_cents) : ""} description="Leave empty to work it out from their rule." />
          {share.part === "work" ? (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <SelectField name="status" label="Work" options={WORK_STATUSES.map(([value, label]) => ({ value, label }))} value={status} onValueChange={setStatus} />
                <DateField name="due_on" label="Due" optional defaultValue={share.due_on ?? ""} />
              </div>
              <TextareaField name="work" label="What to deliver" optional rows={3} maxLength={2000} defaultValue={share.work} />
            </>
          ) : (
            <input type="hidden" name="status" value={share.status} />
          )}
          <SubmitButton className="self-start">Save</SubmitButton>
        </ZodForm>
      </DialogContent>
    </Dialog>
  );
}

/** Puts someone on the sale. The part follows their role, and can be changed. */
function AddShareForm({ saleId, people }: { saleId: number; people: SalePerson[] }) {
  const choices = people.filter((p) => p.active && p.role !== "platform");
  const [personId, setPersonId] = useState(NONE);
  const [part, setPart] = useState<Part>("work");
  const touched = useRef(false);
  const reset = () => {
    setPersonId(NONE);
    setPart("work");
    touched.current = false;
  };
  if (!choices.length)
    return (
      <p className="text-muted-foreground">
        To add a partner, salesperson or developer, first add them under{" "}
        <Link href="/admin/crm/people" className="link">
          Team and partners
        </Link>
        .
      </p>
    );
  return (
    <ZodForm schema={addShareSchema} action={addShareAction.bind(null, saleId)} onSuccess={reset} className="gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          name="person_id"
          label="Who"
          placeholder="Pick someone"
          options={choices.map((p) => ({ value: String(p.id), label: `${p.name} (${roleLabel(p.role).toLowerCase()})` }))}
          value={personId === NONE ? "" : personId}
          onValueChange={(id) => {
            setPersonId(id);
            const person = choices.find((p) => String(p.id) === id);
            if (person && !touched.current) setPart(partForRole(person.role as PaidRole));
          }}
        />
        <SelectField
          name="part"
          label="What they did"
          options={PARTS.map(([value, label]) => ({ value, label }))}
          value={part}
          onValueChange={(v) => {
            touched.current = true;
            setPart(v as Part);
          }}
        />
        <TextField name="amount_cents" label="Amount" prefix="$" inputMode="decimal" optional description="Leave empty to use their pay rule." />
        {part === "work" && <DateField name="due_on" label="Due" optional />}
      </div>
      {part === "work" && <TextareaField name="work" label="What to deliver" optional rows={2} maxLength={2000} placeholder="Home page design, booking form, launch" />}
      <SubmitButton variant="outline" className="self-start">
        <PlusIcon data-icon="inline-start" />
        Add to sale
      </SubmitButton>
    </ZodForm>
  );
}

/** Who is paid from this sale: the partner, the salesperson and anyone who did the work. */
export function SaleShares({ saleId, shares, people }: { saleId: number; shares: ShareMoney[]; people: SalePerson[] }) {
  return (
    <div className="flex flex-col gap-5">
      {shares.length ? (
        <ul className="flex flex-col divide-y">
          {shares.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
              <span className="flex min-w-0 flex-1 basis-full flex-col gap-0.5 sm:basis-0">
                <span className="flex flex-wrap items-center gap-2">
                  <Link href={`/admin/crm/people/${s.person_id}`} className="font-medium hover:underline">
                    {s.person?.name ?? "Someone"}
                  </Link>
                  <span className="text-sm text-muted-foreground">{partLabel(s.part).toLowerCase()}</span>
                  {s.part === "work" && <StatusBadge tone={workTone(s.status)}>{workStatusLabel(s.status)}</StatusBadge>}
                </span>
                <span className="text-sm text-muted-foreground">
                  {s.amount_cents != null ? "Amount set for this sale" : describeRule(s.rule)}
                  {s.part === "work" && s.due_on ? `. Due ${formatDay(s.due_on)}` : ""}
                </span>
                {s.part === "work" && s.work && <span className="text-sm">{s.work}</span>}
              </span>
              <span className="flex flex-col tabular-nums sm:items-end">
                <span className="font-semibold">{money(s.amount)}</span>
                <span className="text-sm text-muted-foreground">{money(s.owed)} owed so far</span>
              </span>
              <span className="ml-auto flex">
                <EditShare share={s} />
                <ActionButton size="icon" variant="ghost" aria-label={`Use ${s.person?.name ?? "their"} current pay rule`} title="Use their current pay rule" action={() => refreshShareRuleAction(s.id)}>
                  <RefreshCwIcon />
                </ActionButton>
                <ConfirmDialog
                  trigger={
                    <Button size="icon" variant="ghost" aria-label={`Remove ${s.person?.name ?? "them"} from this sale`}>
                      <Trash2Icon />
                    </Button>
                  }
                  title={`Remove ${s.person?.name ?? "them"} from this sale?`}
                  description="They won't be paid anything from it."
                  confirmLabel="Remove"
                  destructive
                  onConfirm={() => deleteShareAction(s.id)}
                />
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground">Nobody else is paid from this sale, so all of the net profit is yours.</p>
      )}
      <Separator />
      <AddShareForm saleId={saleId} people={people} />
    </div>
  );
}
