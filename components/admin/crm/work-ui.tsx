"use client";

import { CheckIcon, HammerIcon, PlayIcon } from "lucide-react";
import Link from "next/link";
import { setWorkStatusAction } from "@/app/admin/people-actions";
import { ActionButton } from "@/components/blocks/actions";
import { DataTable, SortHeader, type ColumnDef } from "@/components/blocks/data-table";
import { StatusBadge } from "@/components/blocks/status";
import { money, workStatusLabel } from "@/lib/crm/money";
import type { WorkItem } from "@/lib/crm/people";
import { formatDay, todayHere } from "@/lib/crm/schema";
import { addDays } from "@/lib/reports/range";

const FILTERS = [
  { value: "open", label: "Not delivered" },
  { value: "late", label: "Overdue" },
  { value: "week", label: "Due this week" },
  { value: "delivered", label: "Delivered" },
  { value: "all", label: "All jobs" },
];

function inFilter(w: WorkItem, show: string, today: string) {
  const open = w.status !== "delivered";
  if (show === "all") return true;
  if (show === "delivered") return !open;
  if (show === "late") return open && Boolean(w.due_on) && w.due_on! < today;
  if (show === "week") return open && Boolean(w.due_on) && w.due_on! >= today && w.due_on! <= addDays(today, 7);
  return open;
}

const tone = (w: WorkItem, today: string) => (w.status === "delivered" ? "success" : w.due_on && w.due_on < today ? "danger" : w.status === "in_progress" ? "info" : "neutral");

/** Every job given to developers and helpers: who, what, for which sale, by when, and what it pays. */
export function WorkTable({ work }: { work: WorkItem[] }) {
  const today = todayHere();
  const people = [...new Map(work.filter((w) => w.person).map((w) => [String(w.person_id), w.person!.name])).entries()].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label));
  const columns: ColumnDef<WorkItem>[] = [
    {
      id: "person",
      accessorFn: (w) => w.person?.name ?? "",
      header: ({ column }) => <SortHeader column={column} label="Who" />,
      cell: ({ row }) => (
        <Link href={`/admin/crm/people/${row.original.person_id}`} className="font-medium underline-offset-4 hover:underline">
          {row.original.person?.name ?? "Someone removed"}
        </Link>
      ),
    },
    {
      accessorKey: "work",
      header: "What to deliver",
      cell: ({ row }) => (
        <span className="flex min-w-0 flex-col">
          <span className="line-clamp-2 whitespace-normal">{row.original.work || "Nothing written yet"}</span>
          <Link href={`/admin/crm/sales/${row.original.sale_id}#people`} className="text-sm text-muted-foreground underline-offset-4 hover:underline">
            {row.original.sale_title}
            {row.original.lead_name && `, ${row.original.lead_name}`}
          </Link>
        </span>
      ),
    },
    {
      accessorKey: "due_on",
      header: ({ column }) => <SortHeader column={column} label="Due" />,
      sortingFn: (a, b) => (a.original.due_on ?? "9999").localeCompare(b.original.due_on ?? "9999"),
      cell: ({ row }) =>
        row.original.status === "delivered" && row.original.delivered_on ? (
          <span className="text-sm">Delivered {formatDay(row.original.delivered_on)}</span>
        ) : row.original.due_on ? (
          formatDay(row.original.due_on)
        ) : (
          <span className="text-muted-foreground">No date</span>
        ),
    },
    {
      accessorKey: "status",
      header: "Progress",
      cell: ({ row }) => {
        const w = row.original;
        const late = w.status !== "delivered" && w.due_on && w.due_on < today;
        return <StatusBadge tone={tone(w, today)}>{late ? `Overdue, ${workStatusLabel(w.status).toLowerCase()}` : workStatusLabel(w.status)}</StatusBadge>;
      },
    },
    { accessorKey: "amount", header: ({ column }) => <SortHeader column={column} label="Pay" />, cell: ({ row }) => <span className="font-semibold tabular-nums">{money(row.original.amount)}</span> },
    {
      id: "actions",
      header: () => <span className="sr-only">Move on</span>,
      cell: ({ row }) => {
        const w = row.original;
        if (w.status === "delivered") return null;
        return (
          <span className="flex justify-end gap-1">
            {w.status === "todo" && (
              <ActionButton size="sm" variant="ghost" action={() => setWorkStatusAction(w.id, "in_progress")}>
                <PlayIcon data-icon="inline-start" />
                Started
              </ActionButton>
            )}
            <ActionButton size="sm" variant="outline" action={() => setWorkStatusAction(w.id, "delivered")}>
              <CheckIcon data-icon="inline-start" />
              Delivered
            </ActionButton>
          </span>
        );
      },
    },
  ];
  return (
    <DataTable
      data={work}
      columns={columns}
      getRowId={(w) => String(w.id)}
      filters={{
        search: { placeholder: "Search jobs, sales or clients", text: (w) => `${w.person?.name ?? ""} ${w.work} ${w.sale_title} ${w.lead_name}` },
        status: { label: "Show", options: FILTERS, initial: "open", test: (w, show) => inFilter(w, show, today) },
        picks: people.length > 1 ? [{ key: "person", label: "Who", anyLabel: "Anyone", options: people, test: (w, v) => String(w.person_id) === v }] : [],
        date: { label: "Due", of: (w) => w.due_on },
      }}
      initialSorting={[{ id: "due_on", desc: false }]}
      empty={{
        icon: HammerIcon,
        title: "No jobs yet",
        description: "Add a developer or helper to a sale, with what to deliver and a due date, and the job shows up here.",
      }}
    />
  );
}
