import Link from "next/link";
import { PaletteIcon } from "lucide-react";
import { PageTitle } from "@/components/admin/panel";
import { DetailsForm } from "@/components/admin/documents/details-form";
import { CrmSetup } from "@/components/admin/crm/bits";
import { Section } from "@/components/blocks/page";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth";
import { crmConnected } from "@/lib/crm/db";
import { docBrand } from "@/lib/documents/store";

export const metadata = { title: "Business details" };

export default async function BusinessDetailsPage() {
  await requireAdmin();
  if (!crmConnected()) return <CrmSetup />;
  const { details } = await docBrand();
  return (
    <>
      <PageTitle
        title="Business details"
        actions={
          <Button variant="outline" asChild>
            <Link href="/admin/documents">
              <PaletteIcon data-icon="inline-start" />
              Change the look
            </Link>
          </Button>
        }
      >
        Who your documents come from. These show at the top of every proposal, contract, invoice and receipt, beside the client&apos;s name.
      </PageTitle>
      <Section title="Your details" description="Type them once; every new document uses them.">
        <DetailsForm saved={details} />
      </Section>
    </>
  );
}
