import { PageTitle } from "@/components/admin/panel";
import { SkillsEditor } from "@/components/admin/section-editors";
import { requireAdmin } from "@/lib/auth";
import { fingerprint, readContentFresh } from "@/lib/content";

export const metadata = { title: "Skills" };

export default async function Page() {
  await requireAdmin();
  const { skills } = await readContentFresh();
  return (
    <>
      <PageTitle title="Skills">What you work with, sorted by the layer it belongs to.</PageTitle>
      <SkillsEditor initial={skills} base={fingerprint(skills)} />
    </>
  );
}
