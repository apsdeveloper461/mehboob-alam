import Link from "next/link";
import { StoreIcon } from "lucide-react";
import { PageTitle } from "@/components/admin/panel";
import { CrmSetup } from "@/components/admin/crm/bits";
import { OrderForm } from "@/components/admin/crm/money-ui";
import { EmptyState, Section } from "@/components/blocks/page";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth";
import { getOffer } from "@/lib/content";
import { crmConnected } from "@/lib/crm/db";
import { listPeople } from "@/lib/crm/people";
import { listMethods } from "@/lib/crm/sales";
import { todayHere } from "@/lib/crm/schema";
import { packagesOf } from "@/lib/offer";

export const metadata = { title: "Log an order" };

/** Fiverr and Upwork orders (plan phase 7): the buyer, the lead and its sale in one step. */
export default async function OrdersPage() {
  await requireAdmin();
  if (!crmConnected()) return <CrmSetup />;
  const [people, methods, offer] = await Promise.all([listPeople(), listMethods(), getOffer()]);
  const platforms = people.filter((p) => p.role === "platform" && p.active).map(({ id, name }) => ({ id, name }));

  return (
    <>
      <PageTitle
        title="Log an order"
        actions={
          <Button asChild variant="outline">
            <Link href="/admin/crm/streams/partner">Partner leads</Link>
          </Button>
        }
      >
        An order from Fiverr or Upwork. The buyer is added as a won lead, brought by the platform, with its sale: the platform&apos;s fee and your fees and tax come off on their own. The price waits
        as a payment, to mark paid when the platform releases it.
      </PageTitle>
      <Section title="The order" className="max-w-3xl">
        {platforms.length ? (
          <OrderForm platforms={platforms} methods={methods} packages={packagesOf(offer).map((p) => p.name)} today={todayHere()} />
        ) : (
          <EmptyState
            icon={StoreIcon}
            title="Add a platform first"
            description="Add Fiverr or Upwork under Team and partners, with the role Platform and its fee."
            action={
              <Button asChild>
                <Link href="/admin/crm/people">Team and partners</Link>
              </Button>
            }
          />
        )}
      </Section>
    </>
  );
}
