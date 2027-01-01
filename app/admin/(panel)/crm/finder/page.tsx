import Link from "next/link";
import { Building2, Globe, Search, UserPlus } from "lucide-react";
import { PageTitle } from "@/components/admin/panel";
import { CrmSetup } from "@/components/admin/crm/bits";
import { LeadFinder } from "@/components/admin/crm/finder-ui";
import { Section, StatCard, StatGrid } from "@/components/blocks/page";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth";
import { crmConnected } from "@/lib/crm/db";
import { listSequences } from "@/lib/crm/email";
import { FREE_PAGES, finderMonth, finderReady, monthlyLimit, recentSearches } from "@/lib/crm/finder";

export const metadata = { title: "Lead finder" };

export default async function FinderPage() {
  await requireAdmin();
  if (!crmConnected()) return <CrmSetup />;
  const title = (
    <PageTitle
      title="Lead finder"
      actions={
        <Button asChild variant="outline">
          <Link href="/admin/crm/streams/outreach">Your outreach</Link>
        </Button>
      }
    >
      Find businesses on Google Maps, read their websites for an email and problems worth fixing, and add the ones you want as leads.
    </PageTitle>
  );
  if (!finderReady())
    return (
      <>
        {title}
        <FinderSetup />
      </>
    );

  const [month, limit, recent, sequences] = await Promise.all([finderMonth(), monthlyLimit(), recentSearches(), listSequences()]);
  return (
    <>
      {title}
      <StatGrid className="mb-6">
        <StatCard
          icon={Search}
          label="Searches this month"
          value={`${month.pages.toLocaleString("en-US")} of ${limit.toLocaleString("en-US")}`}
          detail="Each shows up to 20 businesses"
          progress={Math.min(1, month.pages / limit)}
        />
        <StatCard icon={Building2} label="Businesses found" value={month.found.toLocaleString("en-US")} detail="This month" />
        <StatCard icon={Globe} label="With a website" value={month.withSite.toLocaleString("en-US")} detail="Only these can be read for an email" />
        <StatCard icon={UserPlus} label="Added as leads" value={month.added.toLocaleString("en-US")} detail="This month" href="/admin/crm/leads?source=finder" />
      </StatGrid>
      <LeadFinder used={month.pages} limit={limit} recent={recent} sequences={sequences.map((s) => ({ id: s.id, name: s.name }))} />
    </>
  );
}

function FinderSetup() {
  return (
    <Section
      title="Connect Google Maps"
      description={`The finder searches Google's business listings. Google gives ${FREE_PAGES.toLocaleString("en-US")} searches of up to 20 businesses free each month and needs billing turned on even for those.`}
    >
      <ol className="list-decimal space-y-2 pl-6">
        <li>
          In the Google Cloud console, pick or create a project and turn on billing for it. Setting a budget alert under <strong>Billing → Budgets</strong> is a good idea.
        </li>
        <li>
          Under <strong>APIs and services → Library</strong>, turn on <strong>Places API (New)</strong>.
        </li>
        <li>
          Under <strong>APIs and services → Credentials</strong>, create an API key, and restrict it to <strong>Places API (New)</strong>.
        </li>
        <li>
          In a terminal in this folder, run <code className="rounded bg-glaze px-1.5 py-0.5">npm run admin:finder</code> and paste the key. It checks the key with a free search, saves it for this
          computer and the live site, and redeploys.
        </li>
      </ol>
    </Section>
  );
}
