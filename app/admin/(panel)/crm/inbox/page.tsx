import Link from "next/link";
import { PageTitle } from "@/components/admin/panel";
import { CrmSetup, CrmTabs } from "@/components/admin/crm/bits";
import { DraftCard } from "@/components/admin/crm/agent-ui";
import { requireAdmin } from "@/lib/auth";
import { crmConnected } from "@/lib/crm/db";
import { listDrafts } from "@/lib/crm/email";

export const metadata = { title: "Approval inbox" };

export default async function InboxPage() {
  await requireAdmin();
  if (!crmConnected()) return <CrmSetup />;
  const drafts = await listDrafts();
  return (
    <>
      <PageTitle title="Approval inbox">Emails the agents and sequences wrote. Nothing here is sent until you approve it.</PageTitle>
      <CrmTabs current="inbox" />
      {drafts.length ? (
        <div className="space-y-6">
          {drafts.map((d) => (
            <DraftCard key={d.id} draft={d} />
          ))}
        </div>
      ) : (
        <section className="rounded-lg bg-paper p-5 md:p-7">
          <h2 className="text-xl font-bold">Nothing to approve</h2>
          <p className="mt-2 text-ink-soft">
            Drafts arrive here when a reply comes in, when you ask the writer for one on a <Link className="link" href="/admin/crm/leads">lead&rsquo;s page</Link>, or when sequences are set to wait for approval in <Link className="link" href="/admin/crm/email">Email</Link>.
          </p>
        </section>
      )}
    </>
  );
}
