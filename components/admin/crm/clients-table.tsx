"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { UserRoundCheckIcon } from "lucide-react";
import { DataTable, SortHeader, type ColumnDef } from "@/components/blocks/data-table";
import { StatusBadge, type Tone } from "@/components/blocks/status";
import { Button } from "@/components/ui/button";
import { JOURNEY_STEPS, journeyLabel, type Journey } from "@/lib/crm/journey";
import type { ClientRow } from "@/lib/crm/journey-steps";
import { money } from "@/lib/crm/money";
import { formatDay, STREAMS, usd } from "@/lib/crm/schema";

const CONTRACT: Record<Journey["contract"], [Tone, string]> = {
  signed: ["success", "Signed"],
  sent: ["pending", "Waiting to sign"],
  draft: ["neutral", "Draft"],
  none: ["neutral", "None yet"],
  "not needed": ["neutral", "Not needed"],
};

const closed = (c: ClientRow) => c.journey.current === "closed";
const yourMove = (c: ClientRow) => !closed(c) && !c.journey.next.waiting;

function StepBadge({ journey }: { journey: Journey }) {
  const done = journey.current === "closed";
  return <StatusBadge tone={done ? "success" : journey.next.waiting ? "pending" : "info"}>{done ? "Closed" : journeyLabel(journey.current)}</StatusBadge>;
}

function NextAction({ journey }: { journey: Journey }) {
  return (
    <span className="flex flex-col items-start gap-2">
      <span className="text-sm whitespace-normal">{journey.next.text}</span>
      {journey.next.action && (
        <Button asChild size="sm" variant={journey.next.waiting ? "ghost" : "outline"} onClick={(e) => e.stopPropagation()}>
          <Link href={journey.next.action.href}>{journey.next.action.label}</Link>
        </Button>
      )}
    </span>
  );
}

const columns: ColumnDef<ClientRow>[] = [
  {
    id: "client",
    accessorFn: (c) => c.lead.name,
    header: ({ column }) => <SortHeader column={column} label="Client" />,
    cell: ({ row: { original: c } }) => (
      <span className="flex min-w-0 flex-col">
        <Link href={`/admin/crm/leads/${c.lead.id}`} onClick={(e) => e.stopPropagation()} className="font-semibold underline-offset-4 hover:underline">
          {c.lead.name}
        </Link>
        <span className="max-w-[28ch] truncate text-sm text-muted-foreground">{[c.lead.business, c.title].filter(Boolean).join(": ") || "No sale recorded yet"}</span>
        {c.price_cents > 0 && <span className="text-sm text-muted-foreground tabular-nums">{money(c.price_cents)}</span>}
      </span>
    ),
  },
  { id: "step", header: "Next step", cell: ({ row }) => <StepBadge journey={row.original.journey} /> },
  {
    id: "contract",
    header: "Contract",
    cell: ({ row }) => {
      const [tone, word] = CONTRACT[row.original.journey.contract];
      return <StatusBadge tone={tone}>{word}</StatusBadge>;
    },
  },
  {
    id: "due",
    accessorFn: (c) => c.journey.due,
    header: ({ column }) => <SortHeader column={column} label="Still to pay" />,
    cell: ({ row: { original: c } }) => (
      <span className="flex flex-col tabular-nums">
        {usd(c.journey.due)}
        {c.lastPaid && <span className="text-sm text-muted-foreground">Last paid {formatDay(c.lastPaid)}</span>}
      </span>
    ),
  },
  { id: "next", header: "What to do", cell: ({ row }) => <NextAction journey={row.original.journey} /> },
];

/** Every client with their step, contract, what they still owe and what's next. They come in order: your move first, then waiting on them, then closed. */
export function ClientsTable({ clients }: { clients: ClientRow[] }) {
  const router = useRouter();
  const at = (key: string) => clients.filter((c) => c.journey.current === key).length;
  const steps = JOURNEY_STEPS.filter(([key]) => key !== "lead" && at(key) > 0).map(([value, label]) => ({
    value,
    label: value === "closed" ? `Closed (${at(value)})` : `At ${label.toLowerCase()} (${at(value)})`,
  }));
  return (
    <DataTable
      data={clients}
      columns={columns}
      getRowId={(c) => String(c.lead.id)}
      onRowClick={(c) => router.push(`/admin/crm/leads/${c.lead.id}`)}
      filters={{
        search: { placeholder: "Search name, business or sale", text: (c) => `${c.lead.name} ${c.lead.business} ${c.lead.email} ${c.title}` },
        status: {
          key: "step",
          label: "Step",
          options: [{ value: "all", label: `All clients (${clients.length})` }, { value: "open", label: `Still open (${clients.filter((c) => !closed(c)).length})` }, ...steps],
          initial: "all",
          test: (c, step) => step === "all" || (step === "open" ? !closed(c) : c.journey.current === step),
        },
        picks: [
          { key: "contract", label: "Contract", anyLabel: "Any contract", options: Object.entries(CONTRACT).map(([value, [, label]]) => ({ value, label })), test: (c, v) => c.journey.contract === v },
          { key: "stream", label: "Stream", anyLabel: "Any stream", options: STREAMS.map(([value, label]) => ({ value, label })), test: (c, v) => c.lead.stream === v },
        ],
        toggles: [{ key: "yours", label: "Waiting on you", test: yourMove }],
      }}
      empty={{ icon: UserRoundCheckIcon, title: "No clients yet", description: "A lead becomes a client when they accept a proposal, or when you log an order from Fiverr or Upwork." }}
      card={(c) => (
        <div className="flex flex-col gap-2">
          <span className="flex items-start justify-between gap-3">
            <Link href={`/admin/crm/leads/${c.lead.id}`} className="font-semibold underline-offset-4 hover:underline">
              {c.lead.name}
            </Link>
            <span className="tabular-nums">{usd(c.journey.due)}</span>
          </span>
          <span className="flex flex-wrap gap-1.5">
            <StepBadge journey={c.journey} />
            <StatusBadge tone={CONTRACT[c.journey.contract][0]}>{CONTRACT[c.journey.contract][1]}</StatusBadge>
          </span>
          <NextAction journey={c.journey} />
        </div>
      )}
    />
  );
}
