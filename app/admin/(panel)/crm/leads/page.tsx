import Link from "next/link";
import { inputClass } from "@/components/admin/form";
import { PageTitle } from "@/components/admin/panel";
import { CrmSetup, CrmTabs, LeadRow } from "@/components/admin/crm/bits";
import { requireAdmin } from "@/lib/auth";
import { crmConnected, listLeads } from "@/lib/crm/db";
import { SOURCES, STAGES } from "@/lib/crm/schema";

export const metadata = { title: "Leads" };

type Search = { q?: string; stage?: string; source?: string; due?: string };

export default async function LeadsPage({ searchParams }: { searchParams: Promise<Search> }) {
  await requireAdmin();
  if (!crmConnected()) {
    return (
      <>
        <PageTitle title="Leads" />
        <CrmSetup />
      </>
    );
  }
  const params = await searchParams;
  const stage = STAGES.some(([s]) => s === params.stage) ? params.stage : "";
  const source = SOURCES.some(([s]) => s === params.source) ? params.source : "";
  const q = (params.q ?? "").slice(0, 80);
  const due = params.due === "1";
  const leads = await listLeads({ q, stage, source, due });
  const filtered = Boolean(q || stage || source || due);

  return (
    <>
      <PageTitle title="Leads">Everyone you&rsquo;re talking to, newest change first.</PageTitle>
      <CrmTabs current="leads" />

      <form role="search" className="mb-6 grid gap-3 rounded-lg bg-paper p-4 md:grid-cols-[minmax(0,2fr)_repeat(2,minmax(0,1fr))_auto_auto] md:items-end">
        <label className="block">
          <span className="mb-1 block font-semibold">Search</span>
          <input name="q" defaultValue={q} placeholder="Name, business, email" className={inputClass} />
        </label>
        <label className="block">
          <span className="mb-1 block font-semibold">Stage</span>
          <select name="stage" defaultValue={stage} className={inputClass}>
            <option value="">Any stage</option>
            {STAGES.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block font-semibold">Source</span>
          <select name="source" defaultValue={source} className={inputClass}>
            <option value="">Any source</option>
            {SOURCES.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-h-11 items-center gap-2 font-semibold">
          <input type="checkbox" name="due" value="1" defaultChecked={due} className="size-4 accent-cobalt" /> Due or overdue
        </label>
        <button className="btn btn-solid min-h-11 py-2">Show</button>
      </form>

      <section className="rounded-lg bg-paper p-4 md:p-6">
        <p className="mb-2 flex flex-wrap justify-between gap-3 text-ink-soft">
          <span>
            {leads.length} {leads.length === 1 ? "lead" : "leads"}
          </span>
          {filtered && (
            <Link href="/admin/crm/leads" className="link">
              Clear filters
            </Link>
          )}
        </p>
        {leads.length === 0 ? (
          <p className="py-6">{filtered ? "No leads match. Try fewer filters." : "No leads yet. Add your first one, or wait for the website form and Cal.com to add them."}</p>
        ) : (
          <ul>
            {leads.map((lead) => (
              <LeadRow key={lead.id} lead={lead} />
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
