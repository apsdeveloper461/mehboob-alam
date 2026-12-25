import { GithubImport } from "@/components/admin/github-import";
import { PageTitle } from "@/components/admin/panel";
import { requireAdmin } from "@/lib/auth";
import { readContentFresh } from "@/lib/content";

export const metadata = { title: "Import from GitHub" };

export default async function ImportPage() {
  await requireAdmin();
  const { profile, projects } = await readContentFresh();
  const user = profile.socials.map((s) => s.url.match(/github\.com\/([\w-]+)\/?$/)?.[1]).find(Boolean) ?? "";
  return (
    <>
      <PageTitle title="Import from GitHub">
        Public repositories that aren&rsquo;t on the site yet. Imported ones start as drafts, so you can finish them before anyone sees them.
      </PageTitle>
      <GithubImport user={user} known={projects.flatMap((p) => p.repos.map((r) => r.url.toLowerCase().replace(/\/$/, "")))} />
    </>
  );
}
