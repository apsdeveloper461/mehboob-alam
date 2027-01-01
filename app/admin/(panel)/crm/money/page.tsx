import Link from "next/link";
import { PageTitle } from "@/components/admin/panel";
import { CrmSetup } from "@/components/admin/crm/bits";
import { PaymentMethods, TaxForm } from "@/components/admin/crm/money-ui";
import { Section } from "@/components/blocks/page";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth";
import { crmConnected } from "@/lib/crm/db";
import { getMoneySettings, listMethods } from "@/lib/crm/sales";

export const metadata = { title: "Money settings" };

export default async function MoneySettingsPage() {
  await requireAdmin();
  if (!crmConnected()) return <CrmSetup />;
  const [methods, settings] = await Promise.all([listMethods(), getMoneySettings()]);
  return (
    <>
      <PageTitle
        title="Money settings"
        actions={
          <Button asChild variant="outline">
            <Link href="/admin/crm/sales">See sales</Link>
          </Button>
        }
      >
        The fees and tax each new sale starts with. You can still change them on any one sale. Only you know your rates, so nothing is filled in for you.
      </PageTitle>
      <div className="grid items-start gap-6 lg:grid-cols-[3fr_2fr]">
        <Section title="Payment methods" description="How clients pay you, and what each takes on the way. Percentages are of the sale price.">
          <PaymentMethods methods={methods} />
        </Section>
        <Section title="Tax" description="Added to every new sale. Set it to 0 if you don't want a tax line.">
          <TaxForm taxBp={settings.tax_bp} />
        </Section>
      </div>
    </>
  );
}
