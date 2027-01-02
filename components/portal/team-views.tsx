import { BriefcaseIcon, CalendarClockIcon, InboxIcon } from "lucide-react";
import Link from "next/link";
import { EmptyState, PageHeader, Section, StatCard, StatGrid } from "@/components/blocks/page";
import { StageBadge } from "@/components/portal/blocks";
import { LeadItem, PortalPayouts, SalesLeadList, WorkJobList } from "@/components/portal/lists";
import { NextStepForm, SalesNoteForm, StageForm } from "@/components/portal/portal-ui";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { money } from "@/lib/crm/money";
import { activityLabel, formatDay, formatWhen, OPEN_STAGES, type Activity, type Lead } from "@/lib/crm/schema";
import { firstName } from "@/lib/emails";
import type { SalesDashboard, WorkDashboard } from "@/lib/portal/team";

/** The salesperson's and developer's dashboards as markup only, so they can be previewed with made-up rows. */

export function SalesView({ name, data, today }: { name: string; data: SalesDashboard; today: string }) {
  const { leads, due, calls, closed, money: mine } = data;
  const open = leads.filter((l) => OPEN_STAGES.includes(l.stage)).length;
  const b = mine.balance;
  return (
    <>
      <PageHeader title={`Hi ${firstName(name)}`} description="The leads given to you, what's due, and the sales you closed." />
      <StatGrid>
        <StatCard label="Open leads" value={open} detail={`${leads.length} given to you in all`} />
        <StatCard label="Due today" value={due.length} detail={due.length ? "Start with the late ones" : "Nothing waiting"} />
        <StatCard label="Calls coming" value={calls.length} detail={calls[0]?.call_at ? `Next ${formatWhen(calls[0].call_at)}` : "None booked"} />
        <StatCard label="Commission" value={money(b.earned)} detail={`${money(b.toPay)} owed to you now`} />
      </StatGrid>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Section title="Due today or late">
          {due.length ? (
            <ItemGroup>
              {due.map((lead) => (
                <LeadItem key={lead.id} lead={lead} today={today} show="step" />
              ))}
            </ItemGroup>
          ) : (
            <EmptyState icon={InboxIcon} title="All done for today" description="Leads whose next step is due show here." />
          )}
        </Section>
        <Section title="Calls">
          {calls.length ? (
            <ItemGroup>
              {calls.map((lead) => (
                <LeadItem key={lead.id} lead={lead} today={today} show="call" />
              ))}
            </ItemGroup>
          ) : (
            <EmptyState icon={CalendarClockIcon} title="No calls booked" description="Calls booked through the calendar show here." />
          )}
        </Section>
      </div>

      <Section title="All your leads" description="Open one to log a call, set the next step or move its stage.">
        {leads.length ? <SalesLeadList leads={leads} today={today} /> : <EmptyState icon={InboxIcon} title="No leads given to you yet" description="When a lead is given to you, it shows here with its next step." />}
      </Section>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Section title="Sales you closed" description="Your commission on each, and how much of it you've earned so far.">
          {closed.length ? (
            <ItemGroup>
              {closed.map((s) => (
                <Item key={s.id} size="sm">
                  <ItemContent>
                    <ItemTitle>{s.sale_title}</ItemTitle>
                    <ItemDescription>
                      {s.lead_name}, {formatDay(s.closed_on)}, {money(s.price_cents)}
                    </ItemDescription>
                  </ItemContent>
                  <ItemActions className="flex-col items-end gap-0">
                    <span className="font-semibold tabular-nums">{money(s.amount)}</span>
                    <span className="text-sm text-muted-foreground tabular-nums">{money(s.owed)} earned so far</span>
                  </ItemActions>
                </Item>
              ))}
            </ItemGroup>
          ) : (
            <p className="text-muted-foreground">None yet. A lead you move to Won shows here once its sale is recorded.</p>
          )}
        </Section>
        <Section title="Payouts" description="Money paid to you, each with its receipt and, when added, the proof of payment.">
          <PortalPayouts payouts={mine.payouts} />
        </Section>
      </div>
    </>
  );
}

export function SalesLeadView({ lead, activities }: { lead: Lead; activities: Activity[] }) {
  const contact = [
    lead.email && (
      <a key="e" className="link" href={`mailto:${lead.email}`}>
        {lead.email}
      </a>
    ),
    lead.phone && (
      <a key="p" className="link" href={`tel:${lead.phone.replace(/[^+0-9]/g, "")}`}>
        {lead.phone}
      </a>
    ),
    lead.phone && (
      <a key="w" className="link" href={`https://wa.me/${lead.phone.replace(/[^0-9]/g, "")}`} target="_blank" rel="noopener">
        WhatsApp
      </a>
    ),
    lead.link && (
      <a key="l" className="link" href={lead.link} target="_blank" rel="noopener noreferrer">
        {lead.link.replace(/^https?:\/\/(www\.)?/, "").slice(0, 40)}
      </a>
    ),
  ].filter(Boolean);
  const brief = lead.call_brief || lead.research;

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Your leads", href: "/portal/sales" }, { label: lead.name }]}
        title={lead.name}
        description={[lead.business, lead.kind, lead.country].filter(Boolean).join(", ") || undefined}
        actions={<StageBadge stage={lead.stage} />}
      />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-6">
          <Section title="How to reach them">
            {contact.length ? <p className="flex flex-wrap gap-x-5 gap-y-1">{contact}</p> : <p className="text-muted-foreground">No contact details yet.</p>}
            {lead.call_at && <p className="mt-3 font-semibold">Call {formatWhen(lead.call_at)}</p>}
          </Section>
          <Section title="Log what happened">
            <SalesNoteForm leadId={lead.id} />
          </Section>
          <Section title="History">
            {activities.length ? (
              <ol className="flex flex-col gap-4">
                {activities.map((a) => (
                  <li key={a.id} className="flex flex-col gap-0.5">
                    <span className="text-sm text-muted-foreground">
                      {activityLabel[a.kind] ?? a.kind}, {formatWhen(a.created_at)}
                    </span>
                    <span className="whitespace-pre-line">{a.body}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-muted-foreground">Nothing yet.</p>
            )}
          </Section>
        </div>
        <div className="flex flex-col gap-6">
          <Section title="Next step">
            <NextStepForm leadId={lead.id} step={lead.next_step} on={lead.next_step_on ?? ""} />
          </Section>
          <Section title="Stage">
            <StageForm leadId={lead.id} stage={lead.stage} lostReason={lead.lost_reason} />
          </Section>
          {brief && (
            <Section title="Before the call">
              <p className="whitespace-pre-line">{brief}</p>
            </Section>
          )}
        </div>
      </div>
    </>
  );
}

export function WorkView({ name, data, today }: { name: string; data: WorkDashboard; today: string }) {
  const { jobs, money: mine } = data;
  const count = (status: string) => jobs.filter((j) => j.status === status).length;
  const b = mine.balance;
  return (
    <>
      <PageHeader title={`Hi ${firstName(name)}`} description="Your projects: what to deliver, by when, and what each one pays." />
      <StatGrid>
        <StatCard label="To start" value={count("todo")} />
        <StatCard label="In progress" value={count("in_progress")} />
        <StatCard label="Delivered" value={count("delivered")} />
        <StatCard label="Owed to you now" value={money(b.toPay)} detail={b.toCome > 0 ? `${money(b.toCome)} more when the rest is delivered` : `${money(b.paid)} paid so far`} />
      </StatGrid>

      <Section title="Your projects">
        {jobs.length ? (
          <WorkJobList jobs={jobs} today={today} />
        ) : (
          <EmptyState icon={BriefcaseIcon} title="No projects yet" description="Projects you're given show here, with what to deliver and by when." />
        )}
      </Section>

      <Section title="Payouts" description="Money paid to you, each with its receipt and, when added, the proof of payment.">
        <PortalPayouts payouts={mine.payouts} />
      </Section>
    </>
  );
}
