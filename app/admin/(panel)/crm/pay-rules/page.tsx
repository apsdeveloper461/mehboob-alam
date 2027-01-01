import Link from "next/link";
import { PageTitle } from "@/components/admin/panel";
import { CrmSetup } from "@/components/admin/crm/bits";
import { RoleRuleForm } from "@/components/admin/crm/people-ui";
import { Section } from "@/components/blocks/page";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth";
import { crmConnected } from "@/lib/crm/db";
import { getRoleRules } from "@/lib/crm/people";

export const metadata = { title: "Roles and pay rules" };

export default async function PayRulesPage() {
  await requireAdmin();
  if (!crmConnected()) return <CrmSetup />;
  const rules = await getRoleRules();
  return (
    <>
      <PageTitle
        title="Roles and pay rules"
        actions={
          <Button asChild variant="outline">
            <Link href="/admin/crm/people">Team and partners</Link>
          </Button>
        }
      >
        The rule each role starts with. Anyone can have their own rule instead, on their page, and any one sale can be changed by hand. New sales copy the rule in, so changing it here never changes a past sale.
      </PageTitle>
      <div className="grid items-start gap-6 xl:grid-cols-3">
        <Section title="Partners">
          <RoleRuleForm role="partner" value={rules.partner} />
        </Section>
        <Section title="Salespeople">
          <RoleRuleForm role="salesperson" value={rules.salesperson} />
        </Section>
        <Section title="Developers and helpers">
          <RoleRuleForm role="developer" value={rules.developer} />
        </Section>
      </div>
      <p className="mt-6 text-muted-foreground">
        Platforms like Fiverr and Upwork take a fee instead. Set it on the platform&apos;s own page under Team and partners.
      </p>
    </>
  );
}
