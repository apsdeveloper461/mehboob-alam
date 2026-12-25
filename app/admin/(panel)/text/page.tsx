import { PageTitle } from "@/components/admin/panel";
import { CopyEditor } from "@/components/admin/section-editors";
import { requireAdmin } from "@/lib/auth";
import { fingerprint, readContentFresh } from "@/lib/content";

export const metadata = { title: "Headings and text" };

export default async function Page() {
  await requireAdmin();
  const { copy } = await readContentFresh();
  return (
    <>
      <PageTitle title="Headings and text">The standing words on the public pages.</PageTitle>
      <CopyEditor initial={copy} base={fingerprint(copy)} />
    </>
  );
}
