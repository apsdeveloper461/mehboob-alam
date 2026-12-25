import { PageTitle } from "@/components/admin/panel";
import { ProfileEditor } from "@/components/admin/section-editors";
import { requireAdmin } from "@/lib/auth";
import { fingerprint, readContentFresh } from "@/lib/content";

export const metadata = { title: "Profile and contact" };

export default async function Page() {
  await requireAdmin();
  const { profile } = await readContentFresh();
  return (
    <>
      <PageTitle title="Profile and contact">Who you are and how people reach you.</PageTitle>
      <ProfileEditor initial={profile} base={fingerprint(profile)} />
    </>
  );
}
