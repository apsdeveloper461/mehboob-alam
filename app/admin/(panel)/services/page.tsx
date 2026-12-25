import { PageTitle } from "@/components/admin/panel";
import { ServicesEditor } from "@/components/admin/section-editors";
import { requireAdmin } from "@/lib/auth";
import { fingerprint, readContentFresh } from "@/lib/content";

export const metadata = { title: "Services" };

export default async function Page() {
  await requireAdmin();
  const { services } = await readContentFresh();
  return (
    <>
      <PageTitle title="Services">What people can hire you for.</PageTitle>
      <ServicesEditor initial={services} base={fingerprint(services)} />
    </>
  );
}
