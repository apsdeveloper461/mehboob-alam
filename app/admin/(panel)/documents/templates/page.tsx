import Link from "next/link";
import { PaletteIcon } from "lucide-react";
import { PageTitle } from "@/components/admin/panel";
import { TemplateCard } from "@/components/admin/documents/template-editor";
import { CrmSetup } from "@/components/admin/crm/bits";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth";
import { crmConnected } from "@/lib/crm/db";
import { listMethods } from "@/lib/crm/sales";
import { getFlag, getLook } from "@/lib/crm/email";
import { TEMPLATE_KEYS } from "@/lib/documents/kinds";
import { docBrand, getDocTemplates } from "@/lib/documents/store";

export const metadata = { title: "Document templates" };

export default async function DocumentTemplatesPage() {
  await requireAdmin();
  if (!crmConnected()) return <CrmSetup />;
  const [{ look, details }, emailLook, templates, saved, allMethods] = await Promise.all([docBrand(), getLook(), getDocTemplates(), getFlag("document_templates"), listMethods()]);
  const methods = allMethods.filter((m) => m.active && (m.instructions.trim() || m.pay_link)).map(({ name, instructions, pay_link }) => ({ name, instructions, pay_link }));
  const custom = (saved ?? {}) as Record<string, unknown>;
  return (
    <>
      <PageTitle
        title="Document templates"
        actions={
          <Button variant="outline" asChild>
            <Link href="/admin/documents">
              <PaletteIcon data-icon="inline-start" />
              Change the look
            </Link>
          </Button>
        }
      >
        The words each new document starts from. Paste or type them here; the design comes from your document look. Details in double braces, like {"{{first_name}}"}, fill in for each client.
      </PageTitle>
      <div className="flex flex-col gap-6">
        {TEMPLATE_KEYS.map((key) => (
          <TemplateCard key={key} templateKey={key} saved={templates[key]} all={templates} look={look} emailLook={emailLook} details={details} custom={key in custom} methods={methods} />
        ))}
      </div>
    </>
  );
}
