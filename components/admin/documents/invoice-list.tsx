"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { WalletIcon } from "lucide-react";
import { DataTable, SortHeader, type ColumnDef } from "@/components/blocks/data-table";
import { SelectBox } from "@/components/blocks/select-box";
import { StatusBadge, type Tone } from "@/components/blocks/status";
import type { InvoiceRow } from "@/lib/crm/invoices";
import { formatDay } from "@/lib/crm/schema";
import { INVOICE_STATES, invoiceState, usd, type InvoiceState } from "@/lib/documents/model";

const TONE: Record<InvoiceState, Tone> = { planned: "neutral", unsent: "pending", sent: "pending", opened: "info", says_paid: "warning", late: "danger", paid: "success", cancelled: "neutral" };
const LABEL = Object.fromEntries(INVOICE_STATES) as Record<InvoiceState, string>;

type Shown = Pick<InvoiceRow, "status" | "due_on" | "paid_on" | "sent_at" | "viewed_at" | "client_says_paid_at">;

/** Where an invoice stands, with its due or paid day. */
export function InvoiceStatus({ invoice, today }: { invoice: Shown; today: string }) {
  const state = invoiceState(invoice, today);
  const day =
    state === "paid" && invoice.paid_on
      ? ` ${formatDay(invoice.paid_on)}`
      : state === "late" && invoice.due_on
        ? `, due ${formatDay(invoice.due_on)}`
        : (state === "sent" || state === "opened" || state === "unsent") && invoice.due_on
          ? `, due ${formatDay(invoice.due_on)}`
          : "";
  return <StatusBadge tone={TONE[state]}>{`${LABEL[state]}${day}`}</StatusBadge>;
}

const FILTERS = [
  { value: "open", label: "Owed to you" },
  { value: "late", label: "Late" },
  { value: "says_paid", label: "Client says paid" },
  { value: "unsent", label: "Not sent yet" },
  { value: "planned", label: "Planned, not invoiced" },
  { value: "paid", label: "Paid" },
  { value: "cancelled", label: "Cancelled" },
  { value: "all", label: "Everything" },
];

const WHEN = [
  { value: "any", label: "Any date" },
  { value: "month", label: "This month" },
  { value: "last", label: "Last month" },
  { value: "year", label: "This year" },
];

/** The invoice's own date: when it was issued, or made for a planned part. */
const dayOf = (p: InvoiceRow) => p.issued_on ?? p.created_at.slice(0, 10);

function inWhen(day: string, when: string, today: string) {
  if (when === "any") return true;
  if (when === "year") return day.startsWith(today.slice(0, 4));
  if (when === "month") return day.startsWith(today.slice(0, 7));
  const [y, m] = today.split("-").map(Number);
  const last = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
  return day.startsWith(last);
}

/** Every invoice and planned payment: filter by where it stands and when, search by client, number or line. */
export function InvoiceTable({ invoices, today, initial }: { invoices: InvoiceRow[]; today: string; initial: string }) {
  const router = useRouter();
  const [show, setShow] = useState(FILTERS.some((f) => f.value === initial) ? initial : "open");
  const [when, setWhen] = useState("any");
  const shown = useMemo(
    () =>
      invoices.filter((p) => {
        if (!inWhen(dayOf(p), when, today)) return false;
        const state = invoiceState(p, today);
        if (show === "all") return true;
        if (show === "open") return p.status === "invoiced";
        return state === show;
      }),
    [invoices, show, when, today],
  );

  const columns: ColumnDef<InvoiceRow>[] = [
    {
      id: "number",
      accessorFn: (p) => p.invoice_no ?? "",
      header: ({ column }) => <SortHeader column={column} label="Invoice" />,
      cell: ({ row }) => (
        <Link href={`/admin/crm/invoices/${row.original.id}`} className="flex min-w-0 flex-col underline-offset-4 hover:underline">
          <span className="font-semibold tabular-nums">{row.original.invoice_no ?? "Planned"}</span>
          <span className="line-clamp-1 whitespace-normal text-sm text-muted-foreground">{row.original.label}</span>
        </Link>
      ),
    },
    {
      id: "client",
      accessorFn: (p) => p.lead_name,
      header: ({ column }) => <SortHeader column={column} label="Client" />,
      cell: ({ row }) => (
        <span className="flex min-w-0 flex-col">
          <Link href={`/admin/crm/leads/${row.original.lead_id}`} onClick={(e) => e.stopPropagation()} className="font-medium underline-offset-4 hover:underline">
            {row.original.lead_name || "Lead removed"}
          </Link>
          <span className="line-clamp-1 whitespace-normal text-sm text-muted-foreground">{row.original.sale_title || row.original.lead_business}</span>
        </span>
      ),
    },
    {
      accessorKey: "amount_usd",
      header: ({ column }) => <SortHeader column={column} label="Amount" />,
      cell: ({ row }) => <span className="font-semibold tabular-nums">{usd(row.original.amount_usd)}</span>,
    },
    {
      id: "state",
      accessorFn: (p) => invoiceState(p, today),
      header: "Where it stands",
      cell: ({ row }) => <InvoiceStatus invoice={row.original} today={today} />,
    },
    {
      id: "date",
      accessorFn: dayOf,
      header: ({ column }) => <SortHeader column={column} label="Date" />,
      cell: ({ row }) => formatDay(dayOf(row.original)),
    },
  ];

  return (
    <DataTable
      data={shown}
      columns={columns}
      searchText={(p) => `${p.invoice_no ?? ""} ${p.lead_name} ${p.lead_business} ${p.label} ${p.sale_title}`}
      searchPlaceholder="Search by number, client or what it's for"
      getRowId={(p) => String(p.id)}
      onRowClick={(p) => router.push(`/admin/crm/invoices/${p.id}`)}
      toolbar={
        <div className="flex flex-wrap gap-2">
          <SelectBox aria-label="Show" value={show} onValueChange={setShow} options={FILTERS} className="w-56" />
          <SelectBox aria-label="When" value={when} onValueChange={setWhen} options={WHEN} className="w-40" />
        </div>
      }
      initialSorting={[{ id: "date", desc: true }]}
      card={(p) => (
        <Link href={`/admin/crm/invoices/${p.id}`} className="flex flex-col gap-1.5">
          <span className="flex items-start justify-between gap-3">
            <span className="font-semibold">{p.invoice_no ?? "Planned"}</span>
            <span className="font-semibold tabular-nums">{usd(p.amount_usd)}</span>
          </span>
          <span className="text-sm text-muted-foreground">{[p.lead_name, p.label].filter(Boolean).join(", ")}</span>
          <InvoiceStatus invoice={p} today={today} />
        </Link>
      )}
      empty={{
        icon: WalletIcon,
        title: invoices.length === 0 ? "No invoices yet" : "Nothing here with these filters",
        description:
          invoices.length === 0
            ? "Payments are planned when a client accepts a proposal; the first becomes an invoice straight away. You can also add a payment on a lead's page."
            : "Pick another filter above to see the rest.",
      }}
    />
  );
}
