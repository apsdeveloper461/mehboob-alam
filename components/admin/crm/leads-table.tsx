"use client";

import { UsersRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { DataTable, SortHeader, type ColumnDef } from "@/components/blocks/data-table";
import { Button } from "@/components/ui/button";
import { SelectBox } from "@/components/blocks/select-box";
import { Toggle } from "@/components/ui/toggle";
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

/** Every lead in a table you can search, filter, sort and page through. Phones get one card per lead. */
export function LeadsTable({ leads, initial }: { leads: Lead[]; initial: { stage: string; source: string; stream?: string; due: boolean; unfinished: boolean } }) {
  const router = useRouter();
  const [stage, setStage] = useState(initial.stage);
  const [source, setSource] = useState(initial.source);
  const [stream, setStream] = useState(initial.stream ?? "");
  const [due, setDue] = useState(initial.due);
  const [unfinished, setUnfinished] = useState(initial.unfinished);
  const today = todayHere();

  const shown = useMemo(
    () =>
      leads.filter(
        (l) =>
          (!stage || l.stage === stage) &&
          (!source || l.source === source) &&
          (!stream || l.stream === stream) &&
          (!due || (Boolean(l.next_step_on) && l.next_step_on! <= today && (OPEN_STAGES as string[]).includes(l.stage))) &&
          (!unfinished || l.next_step === UNFINISHED_STEP),
      ),
    [leads, stage, source, stream, due, unfinished, today],
  );
  const filtered = Boolean(stage || source || stream || due || unfinished);

  return (
    <DataTable
      data={shown}
      columns={columns}
      getRowId={(l) => String(l.id)}
      searchText={(l) => [l.name, l.business, l.email, l.kind].filter(Boolean).join(" ")}
      searchPlaceholder="Search name, business, email"
      onRowClick={(l) => router.push(`/admin/crm/leads/${l.id}`)}
      empty={
        filtered
          ? undefined
          : {
              icon: UsersRound,
              title: "No leads yet",
              description: "Add your first one, or wait for the website form and Cal.com to add them.",
              action: (
                <Button asChild>
                  <Link href="/admin/crm/leads/new">Add a lead</Link>
                </Button>
              ),
            }
      }
      toolbar={
        <>
          <SelectBox
            aria-label="Stage"
            className="w-auto min-w-36"
            value={stage}
            onValueChange={setStage}
            options={[{ value: "", label: "Any stage" }, ...STAGES.map(([value, label]) => ({ value, label }))]}
          />
          <SelectBox
            aria-label="Stream"
            className="w-auto min-w-36"
            value={stream}
            onValueChange={setStream}
            options={[{ value: "", label: "Any stream" }, ...STREAMS.map(([value, label]) => ({ value, label }))]}
          />
          <SelectBox
            aria-label="Source"
            className="w-auto min-w-36"
            value={source}
            onValueChange={setSource}
            options={[{ value: "", label: "Any source" }, ...SOURCES.map(([value, label]) => ({ value, label }))]}
          />
          <Toggle variant="outline" pressed={due} onPressedChange={setDue}>
            Due or overdue
          </Toggle>
          <Toggle variant="outline" pressed={unfinished} onPressedChange={setUnfinished}>
            Unfinished forms
          </Toggle>
          {filtered && (
            <Button
              variant="ghost"
              onClick={() => {
                setStage("");
                setSource("");
                setStream("");
                setDue(false);
                setUnfinished(false);
              }}
            >
              Clear filters
            </Button>
          )}
        </>
      }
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
