import { PageTitle } from "@/components/admin/panel";
import { ExperienceEditor } from "@/components/admin/section-editors";
import { requireAdmin } from "@/lib/auth";
import { fingerprint, readContentFresh } from "@/lib/content";

export const metadata = { title: "Experience" };

export default async function Page() {
  await requireAdmin();
  const { experience } = await readContentFresh();
  return (
    <>
      <PageTitle title="Experience">Your career, newest first.</PageTitle>
      <ExperienceEditor initial={experience} base={fingerprint(experience)} today={new Date().toISOString().slice(0, 7)} />
    </>
  );
}
