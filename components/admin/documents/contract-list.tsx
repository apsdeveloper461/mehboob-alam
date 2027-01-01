"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { FilePlusIcon, SignatureIcon } from "lucide-react";
import { newContractAction } from "@/app/admin/document-actions";
import { ActionButton } from "@/components/blocks/actions";
import { DataTable, SortHeader, type ColumnDef } from "@/components/blocks/data-table";
import { SelectBox } from "@/components/blocks/select-box";
import { StatusBadge, type Tone } from "@/components/blocks/status";
import { Button } from "@/components/ui/button";
import type { Contract } from "@/lib/crm/contracts";
import { formatDay, formatWhen } from "@/lib/crm/schema";
import { CONTRACT_STATES, contractState, usd, waitingTooLong, type ContractState } from "@/lib/documents/model";

const TONE: Record<ContractState, Tone> = { draft: "neutral", sent: "pending", opened: "info", signed: "success", void: "neutral" };
const LABEL = Object.fromEntries(CONTRACT_STATES) as Record<ContractState, string>;

export function ContractStatus({ contract }: { contract: Pick<Contract, "status" | "viewed_at" | "sent_at"> }) {
  const state = contractState(contract);
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <StatusBadge tone={TONE[state]}>{LABEL[state]}</StatusBadge>
      {waitingTooLong(contract) && <StatusBadge tone="warning">Over 3 days</StatusBadge>}
    </span>
  );
}

export type ContractRow = Contract & { lead_name: string; lead_business: string };

const FILTERS = [
  { value: "waiting", label: "Waiting for a signature" },
  { value: "late", label: "Unsigned after 3 days" },
  { value: "all", label: "All contracts" },
  ...CONTRACT_STATES.map(([value, label]) => ({ value, label })),
];

/** Every contract, filtered by where it stands, with search by client or title. */
export function ContractTable({ contracts, initial }: { contracts: ContractRow[]; initial: string }) {
  const router = useRouter();
  const [show, setShow] = useState(FILTERS.some((f) => f.value === initial) ? initial : "all");
  const shown = contracts.filter((c) => {
    const state = contractState(c);
    if (show === "all") return true;
    if (show === "waiting") return c.status === "sent";
    if (show === "late") return waitingTooLong(c);
    return state === show;
  });

  const columns: ColumnDef<ContractRow>[] = [
    {
      id: "client",
      accessorFn: (c) => c.lead_name,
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
      header: "Contract",
      cell: ({ row }) => (
        <Link href={`/admin/crm/contracts/${row.original.id}`} className="line-clamp-2 whitespace-normal font-medium underline-offset-4 hover:underline">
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
      accessorFn: (c) => contractState(c),
      header: "Where it stands",
      cell: ({ row }) => <ContractStatus contract={row.original} />,
    },
    {
      id: "sent",
      accessorFn: (c) => c.sent_at ?? "",
      header: ({ column }) => <SortHeader column={column} label="Sent" />,
      cell: ({ row }) => (row.original.sent_at ? formatDay(row.original.sent_at.slice(0, 10)) : <span className="text-muted-foreground">Not yet</span>),
    },
    {
      id: "signed",
      accessorFn: (c) => c.signed_at ?? "",
      header: ({ column }) => <SortHeader column={column} label="Signed" />,
      cell: ({ row }) =>
        row.original.signed_at ? (
          <span className="flex flex-col">
            {formatDay(row.original.signed_at.slice(0, 10))}
            <span className="text-sm text-muted-foreground">{row.original.signer_name}</span>
          </span>
        ) : (
          <span className="text-muted-foreground">Not yet</span>
        ),
    },
  ];

  return (
    <DataTable
      data={shown}
      columns={columns}
      searchText={(c) => `${c.lead_name} ${c.lead_business} ${c.title} ${c.signer_name}`}
      searchPlaceholder="Search by client or title"
      getRowId={(c) => String(c.id)}
      onRowClick={(c) => router.push(`/admin/crm/contracts/${c.id}`)}
      toolbar={<SelectBox aria-label="Show" value={show} onValueChange={setShow} options={FILTERS} className="w-60" />}
      initialSorting={[{ id: "sent", desc: true }]}
      card={(c) => (
        <Link href={`/admin/crm/contracts/${c.id}`} className="flex flex-col gap-1.5">
          <span className="flex items-start justify-between gap-3">
            <span className="font-semibold">{c.title}</span>
            <span className="font-semibold tabular-nums">{usd(c.price_usd)}</span>
          </span>
          <span className="text-sm text-muted-foreground">{[c.lead_name, c.lead_business].filter(Boolean).join(", ")}</span>
          <ContractStatus contract={c} />
        </Link>
      )}
      empty={{
        icon: SignatureIcon,
        title: show === "all" ? "No contracts yet" : "Nothing here with this filter",
        description:
          show === "all" ? "A contract draft appears when a client accepts a proposal. You can also start one from a lead's page, under Contracts." : "Pick another filter above to see the rest.",
      }}
    />
  );
}

/** One contract on a lead's page. */
export function ContractCard({ contract }: { contract: Contract }) {
  return (
    <article className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-md border p-4">
      <div className="min-w-0 flex-1">
        <Link href={`/admin/crm/contracts/${contract.id}`} className="font-bold underline-offset-4 hover:underline">
          {contract.title}
        </Link>
        <p className="text-sm text-muted-foreground">
          {usd(contract.price_usd)}
          {contract.signed_at
            ? `, signed by ${contract.signer_name} ${formatWhen(contract.signed_at)}`
            : contract.viewed_at
              ? `, opened ${formatWhen(contract.viewed_at)}`
              : contract.status === "sent"
                ? ", not opened yet"
                : ""}
        </p>
      </div>
      <ContractStatus contract={contract} />
      <Button variant={contract.status === "draft" ? "default" : "outline"} asChild>
        <Link href={`/admin/crm/contracts/${contract.id}`}>{contract.status === "draft" ? "Check and send" : "Open"}</Link>
      </Button>
    </article>
  );
}

/** Starts a contract from the lead's accepted (or latest) proposal and opens it. */
export function NewContract({ leadId, hasOpen }: { leadId: number; hasOpen: boolean }) {
  return (
    <ActionButton variant={hasOpen ? "outline" : "default"} action={() => newContractAction(leadId)}>
      <FilePlusIcon data-icon="inline-start" />
      New contract
    </ActionButton>
  );
}
