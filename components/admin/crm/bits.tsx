import { UserPlus } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDay, formatWhen, sourceLabel, stageLabel, todayHere, usd, type Lead } from "@/lib/crm/schema";

/** Shown in place of the CRM until Supabase is connected. */
export function CrmSetup() {
  return (
    <section className="rounded-lg bg-paper p-6 md:p-8">
      <h2 className="text-xl font-bold">Connect the CRM to Supabase</h2>
      <p className="mt-2 max-w-[62ch] text-ink-soft">
        The tables are ready in your Supabase project <strong>mehboob-alam</strong>. The site only needs its secret key, which stays on the server.
      </p>
      <ol className="mt-5 list-decimal space-y-2 pl-6">
        <li>
          In Supabase, open the project, then <strong>Project Settings → API Keys</strong>, and copy a <strong>secret</strong> key (it starts with <code>sb_secret_</code>).
        </li>
        <li>
          In a terminal in this folder, run <code className="rounded bg-glaze px-1.5 py-0.5">npm run admin:crm</code> and paste it when asked.
        </li>
        <li>It saves the key for this computer and the live site, then redeploys.</li>
      </ol>
    </section>
  );
}

/** Where a lead is in the pipeline. The word carries it; the colour only groups won, lost and the hot stages. */
export function StagePill({ stage }: { stage: string }) {
  const variant = stage === "won" ? "success" : stage === "lost" ? "destructive" : stage === "call_booked" || stage === "proposal_sent" ? "warning" : "secondary";
  return <Badge variant={variant}>{stageLabel(stage)}</Badge>;
}

export function DueText({ lead }: { lead: Lead }) {
  if (!lead.next_step_on) return lead.next_step ? <span className="text-ink-soft">{lead.next_step}</span> : <span className="text-ink-soft">No next step</span>;
  const today = todayHere();
  const late = lead.next_step_on < today;
  const when = lead.next_step_on === today ? "Today" : formatDay(lead.next_step_on);
  return (
    <span className={late ? "font-semibold text-pomegranate" : ""}>
      {late && <span className="sr-only">Overdue: </span>}
      {when}
      {lead.next_step && <span className={late ? "" : "text-ink-soft"}>: {lead.next_step}</span>}
    </span>
  );
}

/** One lead in a list: who, where in the pipeline, and what's next. */
export function LeadRow({ lead }: { lead: Lead }) {
  return (
    <li className="border-b border-line last:border-0">
      <Link href={`/admin/crm/leads/${lead.id}`} className="grid gap-x-6 gap-y-1 px-1 py-3.5 hover:bg-glaze/60 md:grid-cols-[minmax(0,1.3fr)_auto_minmax(0,1.6fr)_auto] md:items-center">
        <span className="min-w-0">
          <span className="block truncate font-semibold">{lead.name}</span>
          <span className="block truncate text-sm text-ink-soft">
            {[lead.business, lead.kind, sourceLabel(lead.source)].filter(Boolean).join(", ")}
          </span>
        </span>
        <span>
          <StagePill stage={lead.stage} />
        </span>
        <span className="min-w-0 text-base">
          {lead.call_at && new Date(lead.call_at) > new Date() ? <span className="font-semibold">Call {formatWhen(lead.call_at)}</span> : <DueText lead={lead} />}
        </span>
        <span className="text-base font-semibold tabular-nums md:text-right">{lead.value_usd ? usd(lead.value_usd) : ""}</span>
      </Link>
    </li>
  );
}

export type CrmTab = "today" | "pipeline" | "leads" | "inbox" | "email";

export function CrmTabs({ current }: { current: CrmTab }) {
  const tabs: [CrmTab, string, string][] = [
    ["today", "/admin/crm", "Today"],
    ["pipeline", "/admin/crm/pipeline", "Pipeline"],
    ["leads", "/admin/crm/leads", "Leads"],
    ["inbox", "/admin/crm/inbox", "Approve"],
    ["email", "/admin/crm/email", "Email"],
  ];
  return (
    <nav aria-label="Sales" className="mb-6 flex flex-wrap items-center gap-2">
      <div className="inline-flex flex-wrap gap-1 rounded-lg bg-muted p-1">
        {tabs.map(([key, href, label]) => (
          <Button key={key} asChild size="sm" variant={current === key ? "default" : "ghost"}>
            <Link href={href} aria-current={current === key ? "page" : undefined}>
              {label}
            </Link>
          </Button>
        ))}
      </div>
      <Button asChild className="ml-auto">
        <Link href="/admin/crm/leads/new">
          <UserPlus data-icon="inline-start" />
          Add a lead
        </Link>
      </Button>
    </nav>
  );
}
