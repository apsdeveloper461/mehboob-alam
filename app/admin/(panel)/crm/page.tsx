import Link from "next/link";
import { PageTitle } from "@/components/admin/panel";
import { CrmSetup, CrmTabs, LeadRow } from "@/components/admin/crm/bits";
import { OutreachButtons } from "@/components/admin/crm/outreach";
import { requireAdmin } from "@/lib/auth";
import { crmConnected, dueLeads, leadsWithoutStep, listLeads, monthNumbers, outreachToday, upcomingCalls } from "@/lib/crm/db";
import { OPEN_STAGES, STAGES, TARGETS, formatWhen, todayHere, usd } from "@/lib/crm/schema";

export const metadata = { title: "Sales today" };

function Target({ label, done, goal }: { label: string; done: number; goal: number }) {
  const share = Math.min(done / goal, 1);
  return (
    <div className="rounded-lg bg-paper p-5">
      <p className="font-semibold">{label}</p>
      <p className="mt-1 text-3xl font-bold">
        {done} <span className="text-lg font-semibold text-ink-soft">of {goal}</span>
      </p>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-glaze" role="img" aria-label={`${Math.round(share * 100)}% of the target`}>
        <div className={`h-full rounded-full ${share >= 1 ? "bg-[#0f9d9a]" : "bg-cobalt"}`} style={{ width: `${share * 100}%` }} />
      </div>
    </div>
  );
}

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
  const [month, sentToday, due, noStep, calls, open] = await Promise.all([monthNumbers(), outreachToday(), dueLeads(), leadsWithoutStep(), upcomingCalls(), listLeads({}, 1000)]);
  const today = todayHere();
  const late = due.filter((l) => (l.next_step_on ?? "") < today);
  const now = due.filter((l) => l.next_step_on === today);
  const monthName = new Date(`${today}T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", timeZone: "UTC" });

  return (
    <>
      <PageTitle title="Sales today">Your follow-ups, outreach and this month&rsquo;s numbers.</PageTitle>
      <CrmTabs current="today" />

      <section aria-labelledby="month" className="mb-10">
        <h2 id="month" className="mb-4 text-xl font-bold">
          {monthName} against the plan{month.wonUsd > 0 && <span className="font-semibold text-ink-soft">, {usd(month.wonUsd)} won</span>}
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Target label="Messages sent" done={month.messages} goal={TARGETS.messages} />
          <Target label="New leads" done={month.leads} goal={TARGETS.leads} />
          <Target label="Calls booked" done={month.calls} goal={TARGETS.calls} />
          <Target label="Clients won" done={month.clients} goal={TARGETS.clients} />
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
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
            {late.length > 0 && <p className="mt-3 text-sm font-semibold text-pomegranate">{late.length} overdue</p>}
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

          <section className="rounded-lg bg-paper p-5 md:p-7">
            <h2 className="text-xl font-bold">Pipeline</h2>
            <dl className="mt-3 divide-y divide-line">
              {STAGES.filter(([s]) => OPEN_STAGES.includes(s)).map(([stage, label]) => {
                const here = open.filter((l) => l.stage === stage);
                return (
                  <div key={stage} className="flex justify-between gap-4 py-2">
                    <dt>
                      <Link href={`/admin/crm/leads?stage=${stage}`} className="link">
                        {label}
                      </Link>
                    </dt>
                    <dd className="tabular-nums">
                      {here.length}
                      <span className="ml-3 inline-block w-20 text-right text-ink-soft">{usd(here.reduce((sum, l) => sum + l.value_usd, 0))}</span>
                    </dd>
                  </div>
                );
              })}
            </dl>
          </section>
        </div>
      </div>
    </>
  );
}
