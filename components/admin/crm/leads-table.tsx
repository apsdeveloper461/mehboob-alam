"use client";

import { UsersRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DataTable, SortHeader, type ColumnDef } from "@/components/blocks/data-table";
import { Button } from "@/components/ui/button";
import { formatWhen, OPEN_STAGES, SOURCES, sourceLabel, STAGES, STREAMS, todayHere, UNFINISHED_STEP, usd, type Lead } from "@/lib/crm/schema";
import { DueText, StagePill } from "./bits";

const upcomingCall = (lead: Lead) => Boolean(lead.call_at && new Date(lead.call_at) > new Date());

const NextStep = ({ lead }: { lead: Lead }) => (upcomingCall(lead) ? <span className="font-semibold">Call {formatWhen(lead.call_at!)}</span> : <DueText lead={lead} />);

const columns: ColumnDef<Lead, unknown>[] = [
  {
    accessorKey: "name",
    header: ({ column }) => <SortHeader column={column} label="Lead" />,
    cell: ({ row }) => (
      <Link href={`/admin/crm/leads/${row.original.id}`} className="flex min-w-0 flex-col" onClick={(e) => e.stopPropagation()}>
        <span className="truncate font-semibold">{row.original.name}</span>
        <span className="truncate text-sm text-muted-foreground">{[row.original.business, row.original.kind, sourceLabel(row.original.source)].filter(Boolean).join(", ")}</span>
      </Link>
    ),
  },
  {
    accessorKey: "stage",
    header: "Stage",
    cell: ({ row }) => <StagePill stage={row.original.stage} />,
    sortingFn: (a, b) => STAGES.findIndex(([k]) => k === a.original.stage) - STAGES.findIndex(([k]) => k === b.original.stage),
  },
  {
    id: "next",
    accessorFn: (lead) => lead.next_step_on ?? "9999",
    header: ({ column }) => <SortHeader column={column} label="Next step" />,
    cell: ({ row }) => <NextStep lead={row.original} />,
  },
  {
    accessorKey: "value_usd",
    header: ({ column }) => (
      <div className="text-right">
        <SortHeader column={column} label="Value" />
      </div>
    ),
    cell: ({ row }) => <div className="text-right font-semibold tabular-nums">{row.original.value_usd ? usd(row.original.value_usd) : ""}</div>,
  },
];

/** Every lead in a table you can search, filter, sort and page through. Phones get one card per lead. Links can open it filtered (?due=1, ?stage=replied, ?unfinished=1). */
export function LeadsTable({ leads }: { leads: Lead[] }) {
  const router = useRouter();
  const today = todayHere();

  return (
    <DataTable
      data={leads}
      columns={columns}
      getRowId={(l) => String(l.id)}
      filters={{
        search: { placeholder: "Search name, business, email", text: (l) => [l.name, l.business, l.email, l.kind].filter(Boolean).join(" ") },
        picks: [
          { key: "stage", label: "Stage", anyLabel: "Any stage", options: STAGES.map(([value, label]) => ({ value, label })), test: (l, v) => l.stage === v },
          { key: "stream", label: "Stream", anyLabel: "Any stream", options: STREAMS.map(([value, label]) => ({ value, label })), test: (l, v) => l.stream === v },
          { key: "source", label: "Source", anyLabel: "Any source", options: SOURCES.map(([value, label]) => ({ value, label })), test: (l, v) => l.source === v },
        ],
        date: { label: "Added", of: (l) => l.created_at.slice(0, 10) },
        toggles: [
          { key: "due", label: "Due or overdue", test: (l) => Boolean(l.next_step_on) && l.next_step_on! <= today && (OPEN_STAGES as string[]).includes(l.stage) },
          { key: "unfinished", label: "Unfinished forms", test: (l) => l.next_step === UNFINISHED_STEP },
        ],
      }}
      onRowClick={(l) => router.push(`/admin/crm/leads/${l.id}`)}
      empty={{
        icon: UsersRound,
        title: "No leads yet",
        description: "Add your first one, or wait for the website form and Cal.com to add them.",
        action: (
          <Button asChild>
            <Link href="/admin/crm/leads/new">Add a lead</Link>
          </Button>
        ),
      }}
      card={(lead) => (
        <Link href={`/admin/crm/leads/${lead.id}`} className="flex flex-col gap-2 rounded-lg border bg-card p-4">
          <span className="flex items-start justify-between gap-3">
            <span className="min-w-0">
              <span className="block truncate font-semibold">{lead.name}</span>
              <span className="block truncate text-sm text-muted-foreground">{[lead.business, sourceLabel(lead.source)].filter(Boolean).join(", ")}</span>
            </span>
            <StagePill stage={lead.stage} />
          </span>
          <span className="flex items-center justify-between gap-3 text-sm">
            <NextStep lead={lead} />
            <span className="font-semibold tabular-nums">{lead.value_usd ? usd(lead.value_usd) : ""}</span>
          </span>
        </Link>
      )}
    />
  );
}
