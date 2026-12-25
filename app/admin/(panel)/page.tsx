import Link from "next/link";
import { DraftList } from "@/components/admin/draft-list";
import { PageTitle, Panel } from "@/components/admin/panel";
import { requireAdmin } from "@/lib/auth";
import { readContentFresh } from "@/lib/content";
import { countUnread } from "@/lib/messages";
import { tileFor } from "@/lib/projects";
import { formatStamp } from "@/lib/site";

export const metadata = { title: "Overview" };

export default async function Overview() {
  await requireAdmin();
  const [content, unread] = await Promise.all([readContentFresh(), countUnread()]);
  const { projects, profile, experience } = content;
  const live = projects.filter((p) => p.published);
  const drafts = projects.filter((p) => !p.published);
  const plain = live.filter((p) => p.kind !== "practice" && !p.cover);
  const silent = live.flatMap((p) => p.gallery.filter((g) => !g.alt).map(() => p));
  const featured = live.filter((p) => p.featured).length;

  const todo = [
    unread > 0 && { href: "/admin/messages", text: unread === 1 ? "1 unread message" : `${unread} unread messages` },
    !profile.cv && { href: "/admin/profile", text: "Upload your CV to add a download button" },
    plain.length > 0 && { href: "/admin/projects?show=no-cover", text: `${plain.length} projects could use a cover picture` },
    silent.length > 0 && { href: `/admin/projects/${silent[0].slug}`, text: `${silent[0].title} has a screenshot without a description` },
    featured < 4 && { href: "/admin/projects", text: "Mark at least four projects as selected work" },
    !experience.some((e) => e.type === "work" && !e.end) && { href: "/admin/experience", text: "No current job is listed" },
  ].filter((t) => t !== false);

  return (
    <>
      <PageTitle
        title={`Hello, ${profile.name.split(" ")[0]}`}
        actions={
          <Link href="/admin/projects/new" className="btn btn-solid">
            Add a project
          </Link>
        }
      >
        {live.length} projects are live and {drafts.length} {drafts.length === 1 ? "is a draft" : "are drafts"}.{" "}
        {content.version === 0
          ? "Nothing has been changed since the site was built."
          : `Last change on ${formatStamp(content.updatedAt)}.`}
      </PageTitle>
      <Panel title={todo.length ? "Worth doing next" : "Everything is up to date"}>
        {todo.length > 0 && (
          <ul className="divide-y divide-line border-y border-line">
            {todo.map((t) => (
              <li key={t.text}>
                <Link href={t.href} className="block py-3.5 font-medium hover:text-cobalt">
                  {t.text}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      {drafts.length > 0 && (
        <Panel title="Drafts" hint="Only you can see these. Publish puts a project on the live site straight away.">
          <DraftList drafts={drafts.map((p) => ({ slug: p.slug, title: p.title, tagline: p.tagline, picture: p.cover || tileFor(p) }))} />
        </Panel>
      )}
      <Panel title="Backup" hint="A file with all the text and settings. Uploaded pictures aren't inside it.">
        <a href="/admin/export" className="btn btn-line">
          Download a backup
        </a>
      </Panel>
    </>
  );
}
