import { PageTitle } from "@/components/admin/panel";
import { SeoEditor } from "@/components/admin/section-editors";
import { requireAdmin } from "@/lib/auth";
import { fingerprint, readContentFresh } from "@/lib/content";
import { SITE_URL } from "@/lib/site";

export const metadata = { title: "Search and sharing" };

export default async function Page() {
  await requireAdmin();
  const { seo } = await readContentFresh();
  return (
    <>
      <PageTitle title="Search and sharing">How the site appears on Google and when someone shares a link.</PageTitle>
      <SeoEditor initial={seo} base={fingerprint(seo)} site={SITE_URL.replace(/^https?:\/\//, "")} />
    </>
  );
}
