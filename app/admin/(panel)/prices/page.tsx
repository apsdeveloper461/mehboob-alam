import { OfferEditor } from "@/components/admin/offer-editor";
import { PageTitle } from "@/components/admin/panel";
import { requireAdmin } from "@/lib/auth";
import { fingerprint, readContentFresh } from "@/lib/content";

export const metadata = { title: "Packages and prices" };

export default async function Page() {
  await requireAdmin();
  const { offer } = await readContentFresh();
  return (
    <>
      <PageTitle title="Packages and prices">Everything on the /hire page. The CRM, proposals and email agents use the same packages and prices.</PageTitle>
      <OfferEditor initial={offer} base={fingerprint(offer)} />
    </>
  );
}
