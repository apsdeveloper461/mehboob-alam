"use client";

import { PencilIcon, PlusIcon, ReceiptIcon, Trash2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  addLineAction,
  addSalePaymentAction,
  deleteLineAction,
  deleteMethodAction,
  deleteSaleAction,
  saveLineAction,
  saveMethodAction,
  saveMoneySettingsAction,
  logOrderAction,
} from "@/app/admin/money-actions";
import type { FormResult } from "@/app/admin/email-actions";
import { ConfirmDialog } from "@/components/blocks/actions";
import { DataTable, SortHeader, type ColumnDef } from "@/components/blocks/data-table";
import { CheckboxField, DateField, SelectField, SubmitButton, TextareaField, TextField, ZodForm } from "@/components/form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { LINE_KINDS, lineKindLabel, money, percent } from "@/lib/crm/money";
import type { PaymentMethod, SaleLine, SaleSummary } from "@/lib/crm/sales";
import { formatDay } from "@/lib/crm/schema";
import { NONE, paymentSchema } from "@/lib/schemas/crm";
import { lineSchema, methodSchema, moneySettingsSchema, orderSchema, saleSchema } from "@/lib/schemas/money";
import { cn } from "@/lib/utils";

const dollars = (cents: number) => (cents / 100).toFixed(cents % 100 === 0 ? 0 : 2);
const pctInput = (bp: number) => String(bp / 100);

export { Ledger } from "./ledger";

/* --------------------------------------------------------- Sales list */

/** Every sale with its money. A row opens the sale. */
export function SalesTable({ sales }: { sales: SaleSummary[] }) {
  const router = useRouter();
  // Everyone on a sale: partners, salespeople, developers.
  const people = [...new Map(sales.flatMap((s) => s.shares.filter((x) => x.person).map((x) => [String(x.person_id), x.person!.name] as const))).entries()]
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label));
  const columns: ColumnDef<SaleSummary, unknown>[] = [
    { accessorKey: "closed_on", header: ({ column }) => <SortHeader column={column} label="Closed" />, cell: ({ row }) => <span className="whitespace-nowrap">{formatDay(row.original.closed_on)}</span> },
    {
      accessorKey: "title",
      header: ({ column }) => <SortHeader column={column} label="Sale" />,
      cell: ({ row }) => (
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-semibold">{row.original.title}</span>
          <span className="truncate text-sm text-muted-foreground">
            {row.original.lead_name}
            {row.original.lead_business ? `, ${row.original.lead_business}` : ""}
          </span>
        </span>
      ),
    },
    { id: "price", accessorFn: (s) => s.price_cents, header: ({ column }) => <SortHeader column={column} label="Price" />, cell: ({ row }) => <span className="tabular-nums">{money(row.original.price_cents)}</span> },
    {
      id: "received",
      accessorFn: (s) => s.paid_cents,
      header: ({ column }) => <SortHeader column={column} label="Received" />,
      cell: ({ row }) => <span className={cn("tabular-nums", row.original.owed_cents > 0 && "text-muted-foreground")}>{money(row.original.paid_cents)}</span>,
    },
    { id: "net", accessorFn: (s) => s.money.net, header: ({ column }) => <SortHeader column={column} label="Net profit" />, cell: ({ row }) => <span className="tabular-nums">{money(row.original.money.net)}</span> },
    {
      id: "yours",
      accessorFn: (s) => s.money.yours,
      header: ({ column }) => <SortHeader column={column} label="Your share" />,
      cell: ({ row }) => (
        <span className="flex items-baseline gap-2 tabular-nums">
          <span className="font-semibold">{money(row.original.money.yours)}</span>
          {row.original.price_cents > 0 && <span className="text-sm text-muted-foreground">{Math.round(row.original.money.margin * 100)}%</span>}
        </span>
      ),
    },
  ];
  return (
    <DataTable
      data={sales}
      columns={columns}
      filters={{
        search: { placeholder: "Search sales or clients", text: (s) => `${s.title} ${s.lead_name} ${s.lead_business} ${s.package}` },
        status: {
          label: "Show",
          options: [
            { value: "all", label: "All sales" },
            { value: "owed", label: "Still being paid" },
            { value: "paid", label: "Paid in full" },
          ],
          initial: "all",
          test: (s, show) => show === "all" || (show === "owed" ? s.owed_cents > 0 : s.owed_cents <= 0),
        },
        picks: people.length ? [{ key: "person", label: "Person", anyLabel: "Anyone on the sale", options: people, test: (s, v) => s.shares.some((x) => String(x.person_id) === v) }] : [],
        date: { label: "Closed", of: (s) => s.closed_on },
      }}
      getRowId={(s) => String(s.id)}
      onRowClick={(s) => router.push(`/admin/crm/sales/${s.id}`)}
      initialSorting={[{ id: "closed_on", desc: true }]}
      empty={{ icon: ReceiptIcon, title: "No sales yet", description: "A sale is recorded when a client accepts a proposal, or from a lead's page with Record a sale." }}
      card={(s) => (
        <div className="flex flex-col gap-1">
          <span className="font-semibold">{s.title}</span>
          <span className="text-sm text-muted-foreground">
            {s.lead_name} · {formatDay(s.closed_on)}
          </span>
          <span className="tabular-nums">
            {money(s.price_cents)} sale, {money(s.money.yours)} yours
          </span>
        </div>
      )}
    />
  );
}

/* ---------------------------------------------------------- Sale form */

type SaleDefaults = { title: string; price_cents: number; closed_on: string; package: string; payment_method_id: number | null; note: string };

/** The sale's details. Used to record a sale and to change it. */
export function SaleForm({ action, sale, methods, packages, submitLabel }: { action: (previous: FormResult, form: FormData) => Promise<FormResult>; sale: SaleDefaults; methods: PaymentMethod[]; packages: string[]; submitLabel: string }) {
  const packageOptions = [...new Set([...packages, ...(sale.package ? [sale.package] : [])])];
  return (
    <ZodForm schema={saleSchema} action={action} className="gap-4">
      <TextField name="title" label="What was sold" defaultValue={sale.title} placeholder="Website for Bright Dental" maxLength={200} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField name="price_cents" label="Sale price" prefix="$" inputMode="decimal" defaultValue={sale.price_cents ? dollars(sale.price_cents) : ""} description="What the client pays, before any fees." />
        <DateField name="closed_on" label="Closed on" defaultValue={sale.closed_on} />
        <SelectField
          name="payment_method_id"
          label="Paid through"
          defaultValue={sale.payment_method_id ? String(sale.payment_method_id) : NONE}
          options={[{ value: NONE, label: "Not chosen yet" }, ...methods.filter((m) => m.active || m.id === sale.payment_method_id).map((m) => ({ value: String(m.id), label: m.name }))]}
          description="Fills in its transaction and withdrawal fees."
        />
        <SelectField name="package" label="Package" defaultValue={sale.package || NONE} options={[{ value: NONE, label: "Not a package" }, ...packageOptions.map((p) => ({ value: p, label: p }))]} />
      </div>
      <TextareaField name="note" label="Notes" optional defaultValue={sale.note} maxLength={2000} rows={2} />
      <SubmitButton className="self-start">{submitLabel}</SubmitButton>
    </ZodForm>
  );
}

export function DeleteSale({ id, title }: { id: number; title: string }) {
  return (
    <ConfirmDialog
      trigger={
        <Button variant="outline">
          <Trash2Icon data-icon="inline-start" />
          Delete sale
        </Button>
      }
      title={`Delete "${title}"?`}
      description="Its fees, taxes and costs go with it. The payments stay on the lead."
      confirmLabel="Delete sale"
      destructive
      onConfirm={() => deleteSaleAction(id)}
    />
  );
}

/* ------------------------------------------- Fee, tax and cost lines */

function LineFields({ line }: { line?: SaleLine }) {
  const [basis, setBasis] = useState(line?.amount_cents != null ? "fixed" : "percent");
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField name="kind" label="Kind" defaultValue={line?.kind ?? "project_cost"} options={LINE_KINDS.map(([value, label]) => ({ value, label }))} />
        <TextField name="label" label="Name" defaultValue={line?.label ?? ""} placeholder="Hosting, Payoneer, Domain" maxLength={120} />
        <SelectField
          name="basis"
          label="Worked out as"
          value={basis}
          onValueChange={setBasis}
          options={[
            { value: "percent", label: "% of the sale price" },
            { value: "fixed", label: "A fixed amount" },
          ]}
        />
        <TextField
          key={basis}
          name="value"
          label={basis === "percent" ? "Percentage" : "Amount"}
          inputMode="decimal"
          prefix={basis === "fixed" ? "$" : undefined}
          suffix={basis === "percent" ? "%" : undefined}
          defaultValue={line ? (basis === "percent" && line.percent_bp != null ? pctInput(line.percent_bp) : basis === "fixed" && line.amount_cents != null ? dollars(line.amount_cents) : "") : ""}
        />
      </div>
    </>
  );
}

function EditLine({ line }: { line: SaleLine }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="icon" variant="ghost" aria-label={`Change ${line.label}`}>
          <PencilIcon />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Change {line.label}</DialogTitle>
          <DialogDescription>Only this sale changes. Your defaults stay the same.</DialogDescription>
        </DialogHeader>
        <ZodForm schema={lineSchema} action={saveLineAction.bind(null, line.id)} onSuccess={() => setOpen(false)} className="gap-4">
          <LineFields line={line} />
          <SubmitButton className="self-start">Save</SubmitButton>
        </ZodForm>
      </DialogContent>
    </Dialog>
  );
}

/** What this sale loses on the way to you, line by line, with a form to add one. */
export function SaleLines({ saleId, lines, priceCents }: { saleId: number; lines: SaleLine[]; priceCents: number }) {
  return (
    <div className="flex flex-col gap-5">
      {lines.length ? (
        <ul className="flex flex-col divide-y">
          {lines.map((line) => (
            <li key={line.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5">
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-medium">{line.label}</span>
                <span className="text-sm text-muted-foreground">
                  {lineKindLabel(line.kind)}
                  {line.percent_bp != null ? `, ${percent(line.percent_bp)} of the sale price` : ", fixed amount"}
                </span>
              </span>
              {line.auto && <Badge variant="secondary">From your defaults</Badge>}
              <span className="tabular-nums">{money(line.amount_cents ?? Math.round((priceCents * (line.percent_bp ?? 0)) / 10_000))}</span>
              <span className="flex">
                <EditLine line={line} />
                <ConfirmDialog
                  trigger={
                    <Button size="icon" variant="ghost" aria-label={`Remove ${line.label}`}>
                      <Trash2Icon />
                    </Button>
                  }
                  title={`Remove ${line.label}?`}
                  description="Net profit and your share go up by its amount."
                  confirmLabel="Remove"
                  destructive
                  onConfirm={() => deleteLineAction(line.id)}
                />
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground">No fees, taxes or costs yet, so all of the sale counts as profit. Add them below.</p>
      )}
      <Separator />
      <ZodForm schema={lineSchema} action={addLineAction.bind(null, saleId)} className="gap-4">
        <LineFields />
        <SubmitButton variant="outline" className="self-start">
          <PlusIcon data-icon="inline-start" />
          Add line
        </SubmitButton>
      </ZodForm>
    </div>
  );
}

/** A payment added here pays for this sale. */
export function AddSalePayment({ saleId }: { saleId: number }) {
  return (
    <ZodForm schema={paymentSchema} action={addSalePaymentAction.bind(null, saleId)} className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr_1fr_auto] sm:items-start">
      <TextField name="label" label="For" placeholder="First half, to start" maxLength={200} />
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

/* ------------------------------------------------------ Money settings */

function MethodFields({ method }: { method?: PaymentMethod }) {
  return (
    <div className="grid gap-4 sm:grid-cols-[2fr_1fr_1fr]">
      <TextField name="name" label="Name" defaultValue={method?.name ?? ""} placeholder="Payoneer" maxLength={60} />
      <TextField name="transaction_bp" label="Transaction fee" suffix="%" inputMode="decimal" defaultValue={method ? pctInput(method.transaction_bp) : ""} placeholder="0" />
      <TextField name="withdrawal_bp" label="Withdrawal fee" suffix="%" inputMode="decimal" defaultValue={method ? pctInput(method.withdrawal_bp) : ""} placeholder="0" />
      <TextareaField
        name="instructions"
        label="How a client pays with it"
        optional
        defaultValue={method?.instructions ?? ""}
        maxLength={2000}
        rows={4}
        className="sm:col-span-3"
        description="In your own words, shown under How to pay on your invoices. Type only what you're happy for clients to see."
      />
      <TextField
        name="pay_link"
        label="Pay link"
        optional
        type="url"
        defaultValue={method?.pay_link ?? ""}
        placeholder="https://"
        maxLength={500}
        className="sm:col-span-3"
        description="A payment request link, if the service gives you one. It becomes a Pay button on the invoice."
      />
      <CheckboxField name="active" label="Offer it on new sales and invoices" defaultChecked={method?.active ?? true} className="sm:col-span-3" />
    </div>
  );
}

function EditMethod({ method }: { method: PaymentMethod }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="icon" variant="ghost" aria-label={`Change ${method.name}`}>
          <PencilIcon />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Change {method.name}</DialogTitle>
          <DialogDescription>New sales use the new fees; sales you already recorded keep theirs. How to pay shows on every open invoice.</DialogDescription>
        </DialogHeader>
        <ZodForm schema={methodSchema} action={saveMethodAction.bind(null, method.id)} onSuccess={() => setOpen(false)} className="gap-4">
          <MethodFields method={method} />
          <SubmitButton className="self-start">Save</SubmitButton>
        </ZodForm>
      </DialogContent>
    </Dialog>
  );
}

/** The ways you get paid, each with what it takes. */
export function PaymentMethods({ methods }: { methods: PaymentMethod[] }) {
  return (
    <div className="flex flex-col gap-5">
      {methods.length ? (
        <ul className="flex flex-col divide-y">
          {methods.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5">
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-medium">{m.name}</span>
                <span className="text-sm text-muted-foreground">
                  {percent(m.transaction_bp)} transaction, {percent(m.withdrawal_bp)} withdrawal
                  {m.instructions.trim() || m.pay_link ? ", how to pay is set" : ", no how-to-pay words yet"}
                </span>
              </span>
              {!m.active && <Badge variant="outline">Not offered</Badge>}
              <span className="flex">
                <EditMethod method={m} />
                <ConfirmDialog
                  trigger={
                    <Button size="icon" variant="ghost" aria-label={`Remove ${m.name}`}>
                      <Trash2Icon />
                    </Button>
                  }
                  title={`Remove ${m.name}?`}
                  description="Sales that used it keep their fees. To keep it for old sales but hide it from new ones, untick Offer it on new sales instead."
                  confirmLabel="Remove"
                  destructive
                  onConfirm={() => deleteMethodAction(m.id)}
                />
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground">No payment methods yet. Add the ones clients pay you through, like Payoneer, Wise or a bank transfer.</p>
      )}
      <Separator />
      <ZodForm schema={methodSchema} action={saveMethodAction.bind(null, null)} className="gap-4">
        <MethodFields />
        <SubmitButton variant="outline" className="self-start">
          <PlusIcon data-icon="inline-start" />
          Add payment method
        </SubmitButton>
      </ZodForm>
    </div>
  );
}

export function TaxForm({ taxBp }: { taxBp: number }) {
  return (
    <ZodForm schema={moneySettingsSchema} action={saveMoneySettingsAction} className="flex-row flex-wrap items-start gap-3">
      <TextField name="tax_bp" label="Government tax" suffix="%" inputMode="decimal" defaultValue={pctInput(taxBp)} className="w-48" description="Of the sale price." />
      <SubmitButton variant="outline" className="mt-7">
        Save
      </SubmitButton>
    </ZodForm>
  );
}

/** A Fiverr or Upwork order in one form: the buyer, what they bought, and the price. */
export function OrderForm({ platforms, methods, packages, today }: { platforms: { id: number; name: string }[]; methods: PaymentMethod[]; packages: string[]; today: string }) {
  return (
    <ZodForm schema={orderSchema} action={logOrderAction} className="gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField name="platform_id" label="Platform" defaultValue={platforms.length === 1 ? String(platforms[0].id) : undefined} options={platforms.map((p) => ({ value: String(p.id), label: p.name }))} description="Its fee comes off the sale on its own." />
        <TextField name="order_ref" label="Order number" optional placeholder="FO1234ABCD" maxLength={80} />
        <TextField name="name" label="Buyer" placeholder="Their name or username" maxLength={120} />
        <TextField name="business" label="Their business" optional maxLength={120} />
        <TextField name="country" label="Country" optional maxLength={80} />
      </div>
      <Separator />
      <TextField name="title" label="What they bought" placeholder="Booking website for a dental clinic" maxLength={200} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField name="price_cents" label="Order price" prefix="$" inputMode="decimal" description="What the buyer paid, before the platform's fee." />
        <DateField name="closed_on" label="Order date" defaultValue={today} />
        <SelectField name="package" label="Package" defaultValue={NONE} options={[{ value: NONE, label: "Not a package" }, ...packages.map((p) => ({ value: p, label: p }))]} />
        <SelectField
          name="payment_method_id"
          label="Withdrawn through"
          defaultValue={NONE}
          options={[{ value: NONE, label: "Not chosen yet" }, ...methods.filter((m) => m.active).map((m) => ({ value: String(m.id), label: m.name }))]}
          description="Fills in its transaction and withdrawal fees."
        />
      </div>
      <TextareaField name="note" label="Notes" optional maxLength={2000} rows={2} />
      <SubmitButton className="self-start">Log the order</SubmitButton>
    </ZodForm>
  );
}
