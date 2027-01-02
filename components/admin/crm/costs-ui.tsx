"use client";

import { PencilIcon, PlusIcon, ReceiptIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";
import { deleteCostAction, saveCostAction } from "@/app/admin/money-actions";
import { ConfirmDialog } from "@/components/blocks/actions";
import { DataTable, SortHeader, type ColumnDef } from "@/components/blocks/data-table";
import { DateField, RadioField, SelectField, SubmitButton, TextareaField, TextField, ZodForm } from "@/components/form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import type { Cost } from "@/lib/crm/costs";
import { money } from "@/lib/crm/money";
import { formatDay, todayHere } from "@/lib/crm/schema";
import { COST_CATEGORIES, COST_REPEATS, costCategoryLabel, costSchema } from "@/lib/schemas/costs";

const dollars = (cents: number) => (cents / 100).toFixed(cents % 100 === 0 ? 0 : 2);

function CostFields({ cost }: { cost?: Cost }) {
  const [repeats, setRepeats] = useState<string>(cost?.repeats ?? "once");
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <TextField name="label" label="What it was" defaultValue={cost?.label ?? ""} placeholder="Vercel, Claude, a new laptop" maxLength={120} className="sm:col-span-2" />
      <TextField name="amount_cents" label="Amount" prefix="$" inputMode="decimal" defaultValue={cost ? dollars(cost.amount_cents) : ""} />
      <SelectField name="category" label="Kind" defaultValue={cost?.category ?? "tools"} options={COST_CATEGORIES.map(([value, label]) => ({ value, label }))} />
      <RadioField
        name="repeats"
        label="Paid"
        orientation="horizontal"
        value={repeats}
        onValueChange={setRepeats}
        options={COST_REPEATS.map(([value, label]) => ({ value, label }))}
        className="sm:col-span-2"
      />
      <DateField name="started_on" label={repeats === "monthly" ? "First paid on" : "Paid on"} defaultValue={cost?.started_on ?? todayHere()} />
      {repeats === "monthly" ? (
        <DateField name="ended_on" label="Stopped on" optional description="Leave empty while you still pay it." defaultValue={cost?.ended_on ?? ""} />
      ) : (
        <input type="hidden" name="ended_on" value="" />
      )}
      <TextareaField name="note" label="Note" optional rows={2} maxLength={500} defaultValue={cost?.note ?? ""} className="sm:col-span-2" />
    </div>
  );
}

/** Add a business cost, in a dialog. */
export function AddCostButton() {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <PlusIcon data-icon="inline-start" />
          Add a cost
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add a business cost</DialogTitle>
          <DialogDescription>Something you paid for the business that belongs to no one sale. A cost for one client&rsquo;s project goes on that sale instead.</DialogDescription>
        </DialogHeader>
        <ZodForm schema={costSchema} action={saveCostAction.bind(null, null)} onSuccess={() => setOpen(false)} className="gap-4">
          <CostFields />
          <SubmitButton className="self-start">Add cost</SubmitButton>
        </ZodForm>
      </DialogContent>
    </Dialog>
  );
}

function EditCost({ cost }: { cost: Cost }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="icon" variant="ghost" aria-label={`Change ${cost.label}`}>
          <PencilIcon />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Change {cost.label}</DialogTitle>
          <DialogDescription>To stop a monthly cost from now on, fill in Stopped on. Reports for earlier months keep counting it.</DialogDescription>
        </DialogHeader>
        <ZodForm schema={costSchema} action={saveCostAction.bind(null, cost.id)} onSuccess={() => setOpen(false)} className="gap-4">
          <CostFields cost={cost} />
          <SubmitButton className="self-start">Save</SubmitButton>
        </ZodForm>
      </DialogContent>
    </Dialog>
  );
}

const running = (c: Cost, today: string) => c.repeats === "monthly" && (!c.ended_on || c.ended_on >= today);

function paidText(c: Cost, today: string) {
  if (c.repeats === "once") return `Once, ${formatDay(c.started_on)}`;
  if (running(c, today)) return `Every month since ${formatDay(c.started_on)}`;
  return `Every month, ${formatDay(c.started_on)} to ${formatDay(c.ended_on!)}`;
}

/** Every business cost, newest first, to search, filter, change or remove. */
export function CostsTable({ costs }: { costs: Cost[] }) {
  const today = todayHere();
  const columns: ColumnDef<Cost>[] = [
    {
      accessorKey: "label",
      header: ({ column }) => <SortHeader column={column} label="Cost" />,
      cell: ({ row }) => (
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-medium">{row.original.label}</span>
          {row.original.note && <span className="line-clamp-1 text-sm text-muted-foreground">{row.original.note}</span>}
        </span>
      ),
    },
    { accessorKey: "category", header: "Kind", cell: ({ row }) => <Badge variant="outline">{costCategoryLabel(row.original.category)}</Badge> },
    {
      accessorKey: "started_on",
      header: ({ column }) => <SortHeader column={column} label="Paid" />,
      cell: ({ row }) => <span className="text-sm whitespace-normal">{paidText(row.original, today)}</span>,
    },
    {
      accessorKey: "amount_cents",
      header: ({ column }) => <SortHeader column={column} label="Amount" />,
      cell: ({ row }) => (
        <span className="font-semibold tabular-nums">
          {money(row.original.amount_cents)}
          {row.original.repeats === "monthly" && <span className="font-normal text-muted-foreground"> a month</span>}
        </span>
      ),
    },
    {
      id: "actions",
      header: () => <span className="sr-only">Actions</span>,
      cell: ({ row }) => (
        <span className="flex justify-end">
          <EditCost cost={row.original} />
          <ConfirmDialog
            trigger={
              <Button size="icon" variant="ghost" aria-label={`Remove ${row.original.label}`}>
                <Trash2Icon />
              </Button>
            }
            title={`Remove ${row.original.label}?`}
            description={
              row.original.repeats === "monthly" ? "Reports stop counting it in every month, also earlier ones. To stop it only from now on, fill in Stopped on instead." : "Reports stop counting it."
            }
            confirmLabel="Remove"
            destructive
            onConfirm={() => deleteCostAction(row.original.id)}
          />
        </span>
      ),
    },
  ];
  return (
    <DataTable
      data={costs}
      columns={columns}
      getRowId={(c) => String(c.id)}
      filters={{
        search: { placeholder: "Search costs", text: (c) => [c.label, c.note, costCategoryLabel(c.category)].join(" ") },
        status: {
          label: "Show",
          options: [
            { value: "all", label: "All costs" },
            { value: "monthly", label: "Monthly, still paid" },
            { value: "once", label: "One-off" },
          ],
          initial: "all",
          test: (c, show) => show === "all" || (show === "monthly" ? running(c, today) : c.repeats === "once"),
        },
        picks: [{ key: "kind", label: "Kind", anyLabel: "Any kind", options: COST_CATEGORIES.map(([value, label]) => ({ value, label })), test: (c, v) => c.category === v }],
        date: { label: "Started", of: (c) => c.started_on },
      }}
      initialSorting={[{ id: "started_on", desc: true }]}
      empty={{ icon: ReceiptIcon, title: "No business costs yet", description: "Add the tools and subscriptions you pay for, so the Money report shows what you really keep." }}
    />
  );
}
