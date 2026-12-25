import { MediaLibrary } from "@/components/admin/media-library";
import { PageTitle } from "@/components/admin/panel";
import { requireAdmin } from "@/lib/auth";
import { readContentFresh } from "@/lib/content";
import { listUploads } from "@/lib/uploads";

export const metadata = { title: "Files" };

export default async function MediaPage() {
  await requireAdmin();
  return (
    <>
      <PageTitle title="Files">Pictures and PDFs you&rsquo;ve uploaded. Big pictures are made smaller before they&rsquo;re sent.</PageTitle>
      <MediaLibrary items={await listUploads(await readContentFresh())} />
    </>
  );
}
