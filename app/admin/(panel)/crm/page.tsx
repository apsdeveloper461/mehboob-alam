import Link from "next/link";
import { BarList, ColumnChart, Stat, type Point } from "@/components/admin/charts";
import { count } from "@/lib/format";
import { PageTitle } from "@/components/admin/panel";
import { CrmSetup, CrmTabs, LeadRow } from "@/components/admin/crm/bits";
import { OutreachButtons } from "@/components/admin/crm/outreach";
import { requireAdmin } from "@/lib/auth";
import { crmConnected, dailyOutreach, dueLeads, leadsWithoutStep, listLeads, monthNumbers, monthlyTrend, outreachToday, upcomingCalls, type MonthPoint } from "@/lib/crm/db";
import { SOURCES, STAGES, TARGETS, formatWhen, todayHere, usd } from "@/lib/crm/schema";

export const metadata = { title: "Sales today" };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const LONG_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function monthPoints(trend: MonthPoint[], key: keyof Omit<MonthPoint, "month">): Point[] {
  return trend.map((t) => {
    const [y, m] = t.month.split("-").map(Number);
    return { key: t.month, short: MONTHS[m - 1], long: `${LONG_MONTHS[m - 1]} ${y}`, value: t[key] };
  });
}

const TREND: [key: keyof typeof TARGETS, title: string, unit: [string, string]][] = [
  ["messages", "Messages sent", ["message", "messages"]],
  ["leads", "New leads", ["lead", "leads"]],
  ["calls", "Calls booked", ["call", "calls"]],
  ["clients", "Clients won", ["client", "clients"]],
];

export default async function SalesToday() {
  await requireAdmin();
  if (!crmConnected()) {
    return (
      <>
        <PageTitle title="Sales">Leads, pipeline and follow-ups.</PageTitle>
        <CrmSetup />
      </>
    );
  }
  const [month, sentToday, due, noStep, calls, leads, trend, daily] = await Promise.all([
    monthNumbers(),
    outreachToday(),
    dueLeads(),
    leadsWithoutStep(),
    upcomingCalls(),
    listLeads({}, 1000),
    monthlyTrend(6),
    dailyOutreach(30),
  ]);
  const today = todayHere();
  const late = due.filter((l) => (l.next_step_on ?? "") < today);
  const now = due.filter((l) => l.next_step_on === today);
  const [, m, d] = today.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(Number(today.slice(0, 4)), m, 0)).getUTCDate();
  const dailyGoal = Math.ceil(TARGETS.messages / daysInMonth);

  const funnel = STAGES.map(([stage, label]) => {
    const here = leads.filter((l) => l.stage === stage);
    const value = here.reduce((sum, l) => sum + l.value_usd, 0);
    return { key: stage, label, value: here.length, note: value ? usd(value) : undefined, href: `/admin/crm/leads?stage=${stage}` };
  });
  const sources = SOURCES.map(([source, label]) => {
    const here = leads.filter((l) => l.source === source);
    const won = here.filter((l) => l.stage === "won").length;
    return { key: source, label, value: here.length, note: won ? `${won} won` : undefined, href: `/admin/crm/leads?source=${source}` };
  })
    .filter((s) => s.value > 0)
    .sort((a, b) => b.value - a.value);
  const openValue = leads.filter((l) => !["won", "lost"].includes(l.stage)).reduce((sum, l) => sum + l.value_usd, 0);

  return (
    <>
      <PageTitle title="Sales today">
        {LONG_MONTHS[m - 1]} {d}. {late.length + now.length === 0 ? "No follow-ups due." : `${late.length + now.length} follow-up${late.length + now.length === 1 ? "" : "s"} due${late.length ? `, ${late.length} overdue` : ""}.`}{" "}
        {openValue > 0 && `${usd(openValue)} in open deals.`}
      </PageTitle>
      <CrmTabs current="today" />

      <section aria-labelledby="month" className="mb-8">
        <h2 id="month" className="mb-4 text-xl font-bold">
          {LONG_MONTHS[m - 1]} against the plan{month.wonUsd > 0 && <span className="font-semibold text-ink-soft">, {usd(month.wonUsd)} won</span>}
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Stat label="Messages sent" value={count(month.messages)} detail={`of ${count(TARGETS.messages)}, about ${dailyGoal} a day`} progress={month.messages / TARGETS.messages} />
          <Stat label="New leads" value={count(month.leads)} detail={`of ${TARGETS.leads}`} progress={month.leads / TARGETS.leads} href="/admin/crm/leads" />
          <Stat label="Calls booked" value={count(month.calls)} detail={`of ${TARGETS.calls}`} progress={month.calls / TARGETS.calls} />
          <Stat label="Clients won" value={count(month.clients)} detail={`of ${TARGETS.clients}`} progress={month.clients / TARGETS.clients} href="/admin/crm/leads?stage=won" />
        </div>
      </section>

      <div className="mb-8 grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <section className="rounded-lg bg-paper p-5 md:p-7">
            <h2 className="text-xl font-bold">Follow up today</h2>
            {late.length + now.length === 0 ? (
              <p className="mt-3 text-ink-soft">Nothing due. Send some outreach, or give your open leads a next step.</p>
            ) : (
              <ul className="mt-3">
                {[...late, ...now].map((lead) => (
                  <LeadRow key={lead.id} lead={lead} />
                ))}
              </ul>
            )}
          </section>

          {noStep.length > 0 && (
            <section className="rounded-lg bg-paper p-5 md:p-7">
              <h2 className="text-xl font-bold">Open leads with no next step</h2>
              <p className="mt-1 text-ink-soft">Give each one a date, so it doesn&rsquo;t go cold.</p>
              <ul className="mt-3">
                {noStep.map((lead) => (
                  <LeadRow key={lead.id} lead={lead} />
                ))}
              </ul>
            </section>
          )}
        </div>

        <div className="space-y-6">
          <section className="rounded-lg bg-paper p-5 md:p-7">
            <h2 className="mb-4 text-xl font-bold">Outreach</h2>
            <OutreachButtons today={sentToday} />
          </section>

          <section className="rounded-lg bg-paper p-5 md:p-7">
            <h2 className="text-xl font-bold">Calls this week</h2>
            {calls.length === 0 ? (
              <p className="mt-3 text-ink-soft">No calls booked. Bookings from Cal.com appear here by themselves.</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {calls.map((lead) => (
                  <li key={lead.id}>
                    <Link href={`/admin/crm/leads/${lead.id}`} className="link font-semibold">
                      {lead.name}
                    </Link>{" "}
                    <span className="text-ink-soft">{formatWhen(lead.call_at!)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      <section aria-labelledby="outreach-trend" className="mb-6 rounded-lg bg-paper p-5 md:p-7">
        <h2 id="outreach-trend" className="text-xl font-bold">
          Messages sent, last 30 days
        </h2>
        <p className="mt-1 text-ink-soft">The dashed line is the pace that reaches {count(TARGETS.messages)} in a month.</p>
        <ColumnChart
          label="Messages sent each day for the last 30 days"
          unit={["message", "messages"]}
          target={{ value: dailyGoal, name: "Daily pace" }}
          points={daily.map(({ day, sent }) => {
            const [y, mm, dd] = day.split("-").map(Number);
            return { key: day, short: `${dd} ${MONTHS[mm - 1]}`, long: new Date(Date.UTC(y, mm - 1, dd)).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }), value: sent };
          })}
        />
      </section>

      <section aria-labelledby="months" className="mb-6">
        <h2 id="months" className="mb-4 text-xl font-bold">
          The last six months
        </h2>
        <div className="grid gap-6 md:grid-cols-2">
          {TREND.map(([key, title, unit]) => (
            <div key={key} className="rounded-lg bg-paper p-5 md:p-6">
              <h3 className="font-bold">{title}</h3>
              <ColumnChart label={`${title} each month`} unit={unit} height="h-32" target={{ value: TARGETS[key], name: "Target" }} points={monthPoints(trend, key)} />
            </div>
          ))}
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        <section className="rounded-lg bg-paper p-5 md:p-7">
          <h2 className="text-xl font-bold">Leads by stage</h2>
          <p className="mb-3 mt-1 text-ink-soft">Every lead you have, with the deal value in each stage.</p>
          <BarList rows={funnel} empty="No leads yet." />
        </section>
        <section className="rounded-lg bg-paper p-5 md:p-7">
          <h2 className="text-xl font-bold">Where leads come from</h2>
          <p className="mb-3 mt-1 text-ink-soft">Spend more time on the sources that bring wins.</p>
          <BarList rows={sources} empty="No leads yet. Sources show up here as you add them." />
        </section>
      </div>
    </>
  );
}
