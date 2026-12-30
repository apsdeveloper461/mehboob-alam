"use client";

import { Wallet } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { cancelPaymentAction, invoiceAction, paidAction } from "@/app/admin/sale-actions";
import { ActionButton, ConfirmDialog } from "@/components/blocks/actions";
import { DataTable, SortHeader, type ColumnDef } from "@/components/blocks/data-table";
import { StatusBadge } from "@/components/blocks/status";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { Payment } from "@/lib/crm/after-sale";
import { formatDay, usd } from "@/lib/crm/schema";

type Row = Payment & { lead_name: string; lead_business: string };
type Show = "open" | "paid" | "all";

function PayStatus({ p, today }: { p: Row; today: string }) {
  if (p.status === "paid") return <StatusBadge tone="success">Paid{p.paid_on ? ` ${formatDay(p.paid_on)}` : ""}</StatusBadge>;
  if (p.status === "invoiced" && p.due_on && p.due_on < today) return <StatusBadge tone="danger">Late, due {formatDay(p.due_on)}</StatusBadge>;
  if (p.status === "invoiced") return <StatusBadge tone="warning">{p.due_on ? `Due ${formatDay(p.due_on)}` : "Invoiced"}</StatusBadge>;
  return <StatusBadge tone="pending">Planned</StatusBadge>;
}

function PayActions({ p }: { p: Row }) {
  return (
    <div className="flex flex-wrap justify-end gap-2" onClick={(e) => e.stopPropagation()}>
      {p.status === "invoiced" && (
        <ActionButton size="sm" action={() => paidAction(p.id)}>
          Paid
        </ActionButton>
      )}
      {p.status === "planned" && (
        <ActionButton size="sm" variant="outline" action={() => invoiceAction(p.id)}>
          Invoice it
        </ActionButton>
      )}
      {(p.status === "planned" || p.status === "invoiced") && (
        <ConfirmDialog
          trigger={
            <Button size="sm" variant="ghost">
              Cancel
            </Button>
          }
          title={`Cancel ${usd(p.amount_usd)} for ${p.label}?`}
          description={`${p.lead_name} won't be reminded about it, and it leaves the totals.`}
          confirmLabel="Cancel payment"
          onConfirm={() => cancelPaymentAction(p.id)}
        />
      )}
    </div>
  );
}

/** Every payment in one table: late ones first, then what's owed, what's planned and what came in. */
export function PaymentsTable({ payments, today }: { payments: Row[]; today: string }) {
  const [show, setShow] = useState<Show>("open");
  const shown = useMemo(() => {
    const rank = (p: Row) => (p.status === "invoiced" && p.due_on && p.due_on < today ? 0 : p.status === "invoiced" ? 1 : p.status === "planned" ? 2 : 3);
    return payments.filter((p) => show === "all" || (show === "paid" ? p.status === "paid" : p.status !== "paid")).sort((a, b) => rank(a) - rank(b) || (a.due_on ?? "").localeCompare(b.due_on ?? ""));
  }, [payments, show, today]);

  const columns: ColumnDef<Row, unknown>[] = [
    {
      accessorKey: "lead_name",
      header: ({ column }) => <SortHeader column={column} label="Client" />,
      cell: ({ row }) => (
        <Link href={`/admin/crm/leads/${row.original.lead_id}`} className="flex min-w-0 flex-col hover:underline">
          <span className="truncate font-semibold">{row.original.lead_name}</span>
          {row.original.lead_business && <span className="truncate text-sm text-muted-foreground">{row.original.lead_business}</span>}
        </Link>
      ),
    },
    { accessorKey: "label", header: "For" },
    {
      accessorKey: "amount_usd",
      header: ({ column }) => <SortHeader column={column} label="Amount" />,
      cell: ({ row }) => <span className="font-semibold tabular-nums">{usd(row.original.amount_usd)}</span>,
    },
    { id: "status", header: "Status", cell: ({ row }) => <PayStatus p={row.original} today={today} /> },
    { id: "actions", header: () => <span className="sr-only">Actions</span>, cell: ({ row }) => <PayActions p={row.original} />, enableHiding: false },
  ];

  return (
    <DataTable
      data={shown}
      columns={columns}
      getRowId={(p) => String(p.id)}
      searchText={(p) => `${p.lead_name} ${p.lead_business} ${p.label}`}
      searchPlaceholder="Search client or what it's for"
      empty={
        payments.length === 0
          ? { icon: Wallet, title: "No payments yet", description: "They're planned when a proposal is accepted, or add one on a lead's page." }
          : undefined
      }
      toolbar={
        <ToggleGroup type="single" variant="outline" value={show} onValueChange={(v) => v && setShow(v as Show)} aria-label="Show">
          <ToggleGroupItem value="open">Open</ToggleGroupItem>
          <ToggleGroupItem value="paid">Paid</ToggleGroupItem>
          <ToggleGroupItem value="all">All</ToggleGroupItem>
        </ToggleGroup>
      }
      card={(p) => (
        <div className="flex flex-col gap-3 rounded-lg border bg-card p-4">
          <div className="flex items-start justify-between gap-3">
            <Link href={`/admin/crm/leads/${p.lead_id}`} className="min-w-0">
              <span className="block truncate font-semibold">{p.lead_name}</span>
              <span className="block truncate text-sm text-muted-foreground">{p.label}</span>
            </Link>
            <span className="font-semibold tabular-nums">{usd(p.amount_usd)}</span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <PayStatus p={p} today={today} />
            <PayActions p={p} />
          </div>
        </div>
      )}
    />
  );
}
