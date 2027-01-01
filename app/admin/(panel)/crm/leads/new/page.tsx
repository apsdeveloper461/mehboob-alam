import { PageTitle } from "@/components/admin/panel";
import { CrmSetup, CrmTabs } from "@/components/admin/crm/bits";
import { LeadForm } from "@/components/admin/crm/lead-form";
import { requireAdmin } from "@/lib/auth";
import { getOffer } from "@/lib/content";
import { crmConnected } from "@/lib/crm/db";
import { peopleChoices } from "@/lib/crm/people";
import { dealPackages } from "@/lib/offer";

export const metadata = { title: "Add a lead" };

export default async function NewLeadPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin();
  const given = await searchParams;
  const one = (key: string, max: number) => (typeof given[key] === "string" ? given[key].trim().slice(0, max) : "");
  const link = one("link", 500);
  const prefill = { name: one("name", 200), business: one("business", 200), link: /^https?:\/\//i.test(link) ? link : "", ...(/linkedin\.com/i.test(link) ? { source: "linkedin" as const } : {}) };
  return (
    <>
      <PageTitle title="Add a lead">Only the name is needed. Fill in the rest as you learn it.</PageTitle>
      <CrmTabs current="leads" />
      {crmConnected() ? <LeadForm prefill={prefill} packages={dealPackages(await getOffer())} people={await peopleChoices()} /> : <CrmSetup />}
    </>
  );
}
