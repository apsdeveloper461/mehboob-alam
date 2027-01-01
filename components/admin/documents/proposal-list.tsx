"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { FileTextIcon } from "lucide-react";
import { DataTable, SortHeader, type ColumnDef } from "@/components/blocks/data-table";
import { SelectBox } from "@/components/blocks/select-box";
import { StatusBadge, type Tone } from "@/components/blocks/status";
import type { Proposal } from "@/lib/crm/after-sale";
import { formatDay } from "@/lib/crm/schema";
import { PROPOSAL_STATES, proposalState, usd, type ProposalState } from "@/lib/documents/model";

const TONE: Record<ProposalState, Tone> = { draft: "neutral", sent: "pending", opened: "info", accepted: "success", declined: "danger", ended: "warning", withdrawn: "neutral" };
const LABEL = Object.fromEntries(PROPOSAL_STATES) as Record<ProposalState, string>;

export function ProposalStatus({ proposal, today }: { proposal: Pick<Proposal, "status" | "valid_until" | "viewed_at">; today: string }) {
  const state = proposalState(proposal, today);
  return <StatusBadge tone={TONE[state]}>{LABEL[state]}</StatusBadge>;
}

export type ProposalRow = Proposal & { lead_name: string; lead_business: string };

const FILTERS = [{ value: "open", label: "Waiting for an answer" }, { value: "all", label: "All proposals" }, ...PROPOSAL_STATES.map(([value, label]) => ({ value, label }))];

/** Every proposal, filtered by where it stands, with search by client or title. */
export function ProposalTable({ proposals, today, initial }: { proposals: ProposalRow[]; today: string; initial: string }) {
  const router = useRouter();
  const [show, setShow] = useState(FILTERS.some((f) => f.value === initial) ? initial : "all");
  const shown = proposals.filter((p) => {
    const state = proposalState(p, today);
    return show === "all" || (show === "open" ? state === "sent" || state === "opened" : state === show);
  });

  const columns: ColumnDef<ProposalRow>[] = [
    {
      id: "client",
      accessorFn: (p) => p.lead_name,
      header: ({ column }) => <SortHeader column={column} label="Client" />,
      cell: ({ row }) => (
        <span className="flex min-w-0 flex-col">
          <Link href={`/admin/crm/leads/${row.original.lead_id}`} onClick={(e) => e.stopPropagation()} className="font-medium underline-offset-4 hover:underline">
            {row.original.lead_name || "Lead removed"}
          </Link>
          {row.original.lead_business && <span className="text-sm text-muted-foreground">{row.original.lead_business}</span>}
        </span>
      ),
    },
    {
      accessorKey: "title",
      header: "Proposal",
      cell: ({ row }) => (
        <Link href={`/admin/crm/proposals/${row.original.id}`} className="line-clamp-2 whitespace-normal font-medium underline-offset-4 hover:underline">
          {row.original.title}
        </Link>
      ),
    },
    {
      accessorKey: "price_usd",
      header: ({ column }) => <SortHeader column={column} label="Price" />,
      cell: ({ row }) => <span className="font-semibold tabular-nums">{usd(row.original.price_usd)}</span>,
    },
    {
      id: "state",
      accessorFn: (p) => proposalState(p, today),
      header: "Where it stands",
      cell: ({ row }) => <ProposalStatus proposal={row.original} today={today} />,
    },
    {
      id: "sent",
      accessorFn: (p) => p.sent_at ?? "",
      header: ({ column }) => <SortHeader column={column} label="Sent" />,
      cell: ({ row }) => (row.original.sent_at ? formatDay(row.original.sent_at.slice(0, 10)) : <span className="text-muted-foreground">Not yet</span>),
    },
    {
      accessorKey: "valid_until",
      header: ({ column }) => <SortHeader column={column} label="Open until" />,
      sortingFn: (a, b) => (a.original.valid_until ?? "9999").localeCompare(b.original.valid_until ?? "9999"),
      cell: ({ row }) => (row.original.valid_until ? formatDay(row.original.valid_until) : <span className="text-muted-foreground">No end date</span>),
    },
  ];

  return (
    <DataTable
      data={shown}
      columns={columns}
      searchText={(p) => `${p.lead_name} ${p.lead_business} ${p.title} ${p.package}`}
      searchPlaceholder="Search by client or title"
      getRowId={(p) => String(p.id)}
      onRowClick={(p) => router.push(`/admin/crm/proposals/${p.id}`)}
      toolbar={<SelectBox aria-label="Show" value={show} onValueChange={setShow} options={FILTERS} className="w-56" />}
      initialSorting={[{ id: "sent", desc: true }]}
      card={(p) => (
        <Link href={`/admin/crm/proposals/${p.id}`} className="flex flex-col gap-1.5">
          <span className="flex items-start justify-between gap-3">
            <span className="font-semibold">{p.title}</span>
            <span className="font-semibold tabular-nums">{usd(p.price_usd)}</span>
          </span>
          <span className="text-sm text-muted-foreground">{[p.lead_name, p.lead_business].filter(Boolean).join(", ")}</span>
          <span>
            <ProposalStatus proposal={p} today={today} />
          </span>
        </Link>
      )}
      empty={{
        icon: FileTextIcon,
        title: show === "all" ? "No proposals yet" : "Nothing here with this filter",
        description: show === "all" ? "Start one from a lead's page, under Proposals. It opens here for you to edit and send." : "Pick another filter above to see the rest.",
      }}
    />
  );
}
