import Link from "next/link";
import { Building2Icon, FileTextIcon } from "lucide-react";
import { PageTitle } from "@/components/admin/panel";
import { DocLookEditor } from "@/components/admin/documents/look-editor";
import { CrmSetup } from "@/components/admin/crm/bits";
import { Section } from "@/components/blocks/page";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth";
import { crmConnected } from "@/lib/crm/db";
import { getLook } from "@/lib/crm/email";
import { fromEmailLook } from "@/lib/documents/look";
import { docBrand, getDocTemplates } from "@/lib/documents/store";

export const metadata = { title: "Document look" };

export default async function DocumentLookPage() {
  await requireAdmin();
  if (!crmConnected()) return <CrmSetup />;
  const [{ look, details }, emailLook, templates] = await Promise.all([docBrand(), getLook(), getDocTemplates()]);
  return (
    <>
      <PageTitle
        title="Document look"
        actions={
          <>
            <Button variant="outline" asChild>
              <Link href="/admin/documents/details">
                <Building2Icon data-icon="inline-start" />
                Business details
              </Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/admin/documents/templates">
                <FileTextIcon data-icon="inline-start" />
                Edit the words
              </Link>
            </Button>
          </>
        }
      >
        One design for every proposal, contract, invoice and receipt you send: on the web page, in the PDF and in the preview. Set it once here; you only write the words.
      </PageTitle>
      <Section title="Look of your documents" description="Starts from your email look, so the two match.">
        <DocLookEditor saved={look} emailLook={fromEmailLook(emailLook)} details={details} sample={{ intro: templates.proposal_intro.body, terms: templates.proposal_terms.body }} />
      </Section>
    </>
  );
}
