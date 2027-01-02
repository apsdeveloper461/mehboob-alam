"use client";

import Link from "next/link";
import { FilterBar, NoMatches, useListFilters, type ListFilters } from "@/components/blocks/list-filters";
import { StatusBadge, type Tone } from "@/components/blocks/status";
import { PayoutTable, StageBadge } from "@/components/portal/blocks";
import { JobActions } from "@/components/portal/portal-ui";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { money, workStatusLabel } from "@/lib/crm/money";
import type { Payout } from "@/lib/crm/people";
import type { PersonShare } from "@/lib/crm/sales";
import { formatDay, formatWhen, OPEN_STAGES, STAGES } from "@/lib/crm/schema";
import type { PartnerLead } from "@/lib/portal/data";
import type { SalesLead } from "@/lib/portal/team";

/** The portal lists that can grow long, each with the shared filter bar. */

const STAGE_CHOICES = STAGES.map(([value, label]) => ({ value, label }));

/** Filters only earn their place once a list is longer than this. */
const FEW = 6;

export function LeadItem({ lead, today, show }: { lead: SalesLead; today: string; show: "step" | "call" | "stage" }) {
  const late = lead.next_step_on && lead.next_step_on < today;
  return (
    <Item size="sm" asChild>
      <Link href={`/portal/sales/${lead.id}`}>
        <ItemContent>
          <ItemTitle>{[lead.name, lead.business].filter(Boolean).join(", ")}</ItemTitle>
          <ItemDescription>
            {show === "call" && lead.call_at
              ? `Call ${formatWhen(lead.call_at)}`
              : lead.next_step || (OPEN_STAGES.includes(lead.stage) ? "No next step yet" : `Added ${formatDay(lead.created_at.slice(0, 10))}`)}
            {show !== "call" && lead.next_step_on ? `, ${late ? "was due" : "due"} ${formatDay(lead.next_step_on)}` : ""}
          </ItemDescription>
        </ItemContent>
        <ItemActions>{show === "step" && late ? <StatusBadge tone="danger">Late</StatusBadge> : <StageBadge stage={lead.stage} />}</ItemActions>
      </Link>
    </Item>
  );
}

/** Every lead a partner sent, with where it stands. */
export function PartnerLeadList({ leads }: { leads: PartnerLead[] }) {
  const spec: ListFilters<PartnerLead> = {
    search: { placeholder: "Search name or business", text: (l) => `${l.name} ${l.business}` },
    picks: [{ key: "stage", label: "Stage", anyLabel: "Any stage", options: STAGE_CHOICES, test: (l, v) => l.stage === v }],
    date: { label: "Sent", of: (l) => l.created_at.slice(0, 10) },
  };
  const f = useListFilters(spec, leads);
  return (
    <div className="flex flex-col gap-3">
      {leads.length > FEW && <FilterBar spec={spec} state={f} />}
      {f.shown.length ? (
        <ItemGroup className="max-h-[32rem] overflow-y-auto">
          {f.shown.map((lead) => (
            <Item key={lead.id} size="sm">
              <ItemContent>
                <ItemTitle>{[lead.name, lead.business].filter(Boolean).join(", ")}</ItemTitle>
                <ItemDescription>Sent {formatDay(lead.created_at.slice(0, 10))}</ItemDescription>
              </ItemContent>
              <ItemActions>
                <StageBadge stage={lead.stage} />
              </ItemActions>
            </Item>
          ))}
        </ItemGroup>
      ) : (
        <NoMatches onClear={f.clear} />
      )}
    </div>
  );
}

/** Every lead given to a salesperson. */
export function SalesLeadList({ leads, today }: { leads: SalesLead[]; today: string }) {
  const spec: ListFilters<SalesLead> = {
    search: { placeholder: "Search name or business", text: (l) => `${l.name} ${l.business} ${l.next_step}` },
    status: {
      label: "Show",
      options: [
        { value: "open", label: "Still open" },
        { value: "all", label: "All leads" },
        { value: "won", label: "Won" },
        { value: "lost", label: "Lost" },
      ],
      initial: "open",
      test: (l, show) => show === "all" || (show === "open" ? OPEN_STAGES.includes(l.stage) : l.stage === show),
    },
    picks: [{ key: "stage", label: "Stage", anyLabel: "Any stage", options: STAGE_CHOICES.filter((s) => OPEN_STAGES.includes(s.value)), test: (l, v) => l.stage === v }],
    toggles: [{ key: "due", label: "Due or late", test: (l) => Boolean(l.next_step_on) && l.next_step_on! <= today && OPEN_STAGES.includes(l.stage) }],
    date: { label: "Added", of: (l) => l.created_at.slice(0, 10) },
  };
  const f = useListFilters(spec, leads);
  return (
    <div className="flex flex-col gap-3">
      <FilterBar spec={spec} state={f} />
      {f.shown.length ? (
        <ItemGroup className="max-h-[36rem] overflow-y-auto">
          {f.shown.map((lead) => (
            <LeadItem key={lead.id} lead={lead} today={today} show="stage" />
          ))}
        </ItemGroup>
      ) : (
        <NoMatches onClear={f.clear} />
      )}
    </div>
  );
}

const WORK_TONE: Record<string, Tone> = { todo: "pending", in_progress: "info", delivered: "success" };

/** A developer's projects: what to deliver, by when, and what each pays. */
export function WorkJobList({ jobs, today }: { jobs: PersonShare[]; today: string }) {
  const open = (j: PersonShare) => j.status !== "delivered";
  const spec: ListFilters<PersonShare> = {
    search: { placeholder: "Search your projects", text: (j) => `${j.work} ${j.sale_title} ${j.lead_name}` },
    status: {
      label: "Show",
      options: [
        { value: "all", label: "All projects" },
        { value: "open", label: "Not delivered" },
        { value: "late", label: "Late" },
        { value: "delivered", label: "Delivered" },
      ],
      initial: "all",
      test: (j, show) => show === "all" || (show === "open" ? open(j) : show === "late" ? open(j) && Boolean(j.due_on) && j.due_on! < today : !open(j)),
    },
    date: { label: "Due", of: (j) => j.due_on },
  };
  const f = useListFilters(spec, jobs);
  return (
    <div className="flex flex-col gap-3">
      {jobs.length > FEW && <FilterBar spec={spec} state={f} />}
      {f.shown.length ? (
        <ItemGroup>
          {f.shown.map((job) => {
            const late = open(job) && job.due_on && job.due_on < today;
            const [first, ...more] = job.work.split("\n");
            const title = first.trim().slice(0, 80) || job.sale_title;
            const rest = more.join("\n").trim();
            return (
              <Item key={job.id} variant="outline" className="items-start">
                <ItemContent className="gap-1.5">
                  <ItemTitle>{title}</ItemTitle>
                  <ItemDescription className="line-clamp-none">
                    {job.sale_title} for {job.lead_name}
                    {job.due_on ? `. ${job.status === "delivered" ? "Was due" : "Due"} ${formatDay(job.due_on)}` : ""}
                    {job.delivered_on ? `. Delivered ${formatDay(job.delivered_on)}` : ""}.
                  </ItemDescription>
                  {rest && <p className="whitespace-pre-line text-sm">{rest}</p>}
                  <p className="flex flex-wrap items-center gap-2 text-sm">
                    <StatusBadge tone={late ? "danger" : (WORK_TONE[job.status] ?? "neutral")}>{late ? "Late" : workStatusLabel(job.status)}</StatusBadge>
                    <span className="tabular-nums">
                      Pays {money(job.amount)}
                      {job.owed > 0 ? `, ${money(job.owed)} earned` : ""}
                    </span>
                  </p>
                </ItemContent>
                <ItemActions>
                  <JobActions shareId={job.id} status={job.status} title={title} />
                </ItemActions>
              </Item>
            );
          })}
        </ItemGroup>
      ) : (
        <NoMatches onClear={f.clear} />
      )}
    </div>
  );
}

/** Money paid to someone, with receipts. Its filters use their own keys, so they don't clash with the list above it. */
export function PortalPayouts({ payouts }: { payouts: Payout[] }) {
  const spec: ListFilters<Payout> = {
    prefix: "pay",
    search: { placeholder: "Search receipt or method", text: (p) => `${p.receipt_no ?? ""} ${p.method}` },
    date: { label: "Paid", of: (p) => p.paid_on },
  };
  const f = useListFilters(spec, payouts);
  if (payouts.length <= FEW) return <PayoutTable payouts={payouts} />;
  return (
    <div className="flex flex-col gap-3">
      <FilterBar spec={spec} state={f} />
      {f.shown.length ? <PayoutTable payouts={f.shown} /> : <NoMatches onClear={f.clear} />}
    </div>
  );
}
