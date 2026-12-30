import Link from "next/link";
import { Stat } from "@/components/admin/charts";
import { PageTitle } from "@/components/admin/panel";
import { CrmSetup, CrmTabs } from "@/components/admin/crm/bits";
import { DoNotContact, RunNow, SettingsForm } from "@/components/admin/crm/email-ui";
import { requireAdmin } from "@/lib/auth";
import { crmConnected } from "@/lib/crm/db";
import { dnsChecks, emailStats, getSettings, listSuppressions, listTemplates } from "@/lib/crm/email";
import { fromAddress, mailReady, webhookReady } from "@/lib/crm/mail";
import { count } from "@/lib/format";
import { AgentSettingsForm } from "@/components/admin/crm/agent-ui";
import { agentsReady, getAgentSettings, MODEL } from "@/lib/crm/agents";

export const metadata = { title: "Email" };

const pct = (part: number, whole: number) => (whole ? `${((part / whole) * 100).toFixed(1)}%` : "0%");

export default async function EmailPage() {
  await requireAdmin();
  if (!crmConnected()) return <CrmSetup />;
  const [settings, templates, suppressions, stats, dns] = await Promise.all([getSettings(), listTemplates(), listSuppressions(), emailStats(30), dnsChecks()]);
  const agentSettings = await getAgentSettings();
  const setup = [
    ["RESEND_API_KEY and MAIL_FROM", mailReady(), mailReady() ? `Sending as ${fromAddress()}` : "Add both in Vercel → Settings → Environment Variables."],
    ["RESEND_WEBHOOK_SECRET", webhookReady(), webhookReady() ? "Replies and bounces reach the CRM." : "Add a webhook in Resend pointing at /hooks/resend, then copy its signing secret."],
    ["CRON_SECRET", Boolean(process.env.CRON_SECRET), process.env.CRON_SECRET ? "The hourly pass can run." : "Add it in Vercel and as a GitHub repository secret."],
    ["ANTHROPIC_API_KEY", agentsReady(), agentsReady() ? `Agents write with ${MODEL}.` : "Add it in Vercel to turn on research, drafting, reply sorting and call briefs."],
    ["Footer address", Boolean(settings.postalAddress), settings.postalAddress ? settings.postalAddress : "Add a postal address in the settings below."],
  ] as const;
  const bounceRate = stats.sent ? stats.bounced / stats.sent : 0;
  const spamRate = stats.sent ? stats.complained / stats.sent : 0;

  return (
    <>
      <PageTitle title="Email">Sending, replies and the rules that keep your address trusted.</PageTitle>
      <CrmTabs current="email" />

      <section className="mb-6 rounded-lg bg-paper p-5 md:p-7">
        <h2 className="text-xl font-bold">Set-up</h2>
        <ul className="mt-4 space-y-2">
          {setup.map(([name, ok, note]) => (
            <li key={name} className="flex flex-wrap gap-x-3">
              <span className={`font-semibold ${ok ? "text-[#0a5a3a]" : "text-pomegranate"}`}>{ok ? "Ready" : "Missing"}</span>
              <span className="font-semibold">{name}</span>
              <span className="text-ink-soft">{note}</span>
            </li>
          ))}
        </ul>
        {dns.length > 0 && (
          <>
            <h3 className="mt-6 text-lg font-bold">Domain records</h3>
            <ul className="mt-3 space-y-2">
              {dns.map((d) => (
                <li key={d.name}>
                  <span className={`mr-3 font-semibold ${d.ok ? "text-[#0a5a3a]" : "text-pomegranate"}`}>{d.ok ? "Found" : "Missing"}</span>
                  <span className="font-semibold">{d.name}</span> <code className="text-sm text-ink-soft">{d.host}</code>
                  {!d.ok && <span className="block text-sm text-ink-soft">{d.fix}</span>}
                </li>
              ))}
            </ul>
          </>
        )}
        <div className="mt-6">
          <RunNow />
        </div>
      </section>

      <section className="mb-6 rounded-lg bg-paper p-5 md:p-7">
        <h2 className="text-xl font-bold">Last 30 days</h2>
        <div className="mt-5 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          <Stat label="Sent" value={count(stats.sent)} detail={`${stats.today} today, ${stats.todayAutomatic} of ${settings.dailyCap} automatic`} />
          <Stat label="Replies" value={count(stats.replies)} detail={stats.sent ? `${pct(stats.replies, stats.sent)} of sent` : undefined} />
          <Stat label="Bounced" value={pct(stats.bounced, stats.sent)} detail={bounceRate >= 0.02 ? "Over 2%: clean the list before sending more" : "Keep under 2%"} />
          <Stat label="Marked as spam" value={pct(stats.complained, stats.sent)} detail={spamRate >= 0.003 ? "Over 0.3%: slow down and check the wording" : "Keep under 0.3%"} />
        </div>
        <p className="mt-4 text-ink-soft">
          {count(stats.unsubscribed)} unsubscribed, {count(stats.queued)} waiting to send, {count(stats.drafts)} waiting for approval. Opens aren&rsquo;t tracked: the tracking is unreliable and hurts delivery.
        </p>
      </section>

      <section className="mb-6 rounded-lg bg-paper p-5 md:p-7">
        <h2 className="text-xl font-bold">Settings</h2>
        <p className="mt-1 text-ink-soft">
          Write the emails in <Link className="link" href="/admin/crm/templates">Templates</Link> and put them in order in <Link className="link" href="/admin/crm/sequences">Sequences</Link>.
        </p>
        <div className="mt-5">
          <SettingsForm settings={settings} templates={templates} />
        </div>
      </section>

      <section className="rounded-lg bg-paper p-5 md:p-7">
        <h2 className="text-xl font-bold">Do not contact</h2>
        <p className="mt-1 mb-5 text-ink-soft">Nothing is ever sent to these addresses. Unsubscribes, hard bounces and spam reports are added on their own.</p>
        <DoNotContact list={suppressions} />
      </section>
      <section className="mt-6 rounded-lg bg-paper p-5 md:p-7">
        <h2 className="text-xl font-bold">Agents</h2>
        <p className="mt-1 mb-5 text-ink-soft">They read and draft. Every email they write waits in <Link className="link" href="/admin/crm/inbox">Approve</Link> until you send it.</p>
        <AgentSettingsForm settings={agentSettings} />
      </section>
    </>
  );
}
