import Link from "next/link";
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

export function StagePill({ stage }: { stage: string }) {
  const tone =
    stage === "won" ? "bg-[#d8f1e4] text-[#0a5a3a]" : stage === "lost" ? "bg-[#f6dde3] text-[#8f2039]" : stage === "call_booked" || stage === "proposal_sent" ? "bg-[#fdf0cf] text-[#7a5300]" : "bg-glaze text-ink";
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-sm font-semibold ${tone}`}>{stageLabel(stage)}</span>;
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
    <nav aria-label="Sales" className="mb-8 flex flex-wrap gap-2">
      {tabs.map(([key, href, label]) => (
        <Link key={key} href={href} aria-current={current === key ? "page" : undefined} className={`rounded-md px-4 py-2 font-semibold ${current === key ? "bg-ink text-paper" : "bg-paper hover:bg-glaze"}`}>
          {label}
        </Link>
      ))}
      <Link href="/admin/crm/leads/new" className="btn btn-solid ml-auto min-h-10 py-1.5">
        Add a lead
      </Link>
    </nav>
  );
}
