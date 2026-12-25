import Link from "next/link";
import { PageTitle } from "@/components/admin/panel";
import { ProjectList, type Row } from "@/components/admin/project-list";
import { requireAdmin } from "@/lib/auth";
import { readContentFresh } from "@/lib/content";
import { tileFor } from "@/lib/projects";

export const metadata = { title: "Projects" };

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  await requireAdmin();
  const { show } = await searchParams;
  const { projects } = await readContentFresh();
  const rows: Row[] = projects.map((p) => ({
    slug: p.slug,
    title: p.title,
    kind: p.kind,
    date: p.date,
    picture: p.cover || tileFor(p),
    hasCover: Boolean(p.cover),
    published: p.published,
    featured: p.featured,
    inHero: p.inHero,
  }));
  return (
    <>
      <PageTitle
        title="Projects"
        actions={
          <>
            <Link href="/admin/import" className="btn btn-line">
              Import from GitHub
            </Link>
            <Link href="/admin/projects/new" className="btn btn-solid">
              Add a project
            </Link>
          </>
        }
      >
        The order here is the order on the site. Drag to rearrange.
      </PageTitle>
      <ProjectList rows={rows} start={show === "drafts" || show === "no-cover" || show === "live" ? show : "all"} />
    </>
  );
}
