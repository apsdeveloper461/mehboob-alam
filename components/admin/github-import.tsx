"use client";

import { CircleCheck, GitBranchPlus, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/blocks/page";
import { Loading, TableSkeleton } from "@/components/blocks/skeletons";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { importRepos, type Repo } from "@/app/admin/actions";

async function fetchRepos(user: string): Promise<Repo[]> {
  const all: Repo[] = [];
  for (let page = 1; page <= 5; page++) {
    const response = await fetch(`https://api.github.com/users/${user}/repos?per_page=100&sort=created&page=${page}`);
    if (!response.ok) throw new Error(response.status === 403 ? "GitHub's hourly limit is used up. Try again in an hour." : "GitHub didn't answer. Try again in a minute.");
    const list = (await response.json()) as Repo[];
    all.push(
      ...list.map(({ name, description, html_url, homepage, language, topics, created_at, fork }) => ({ name, description, html_url, homepage, language, topics: topics ?? [], created_at, fork })),
    );
    if (list.length < 100) break;
  }
  return all;
}

export function GithubImport({ user, known }: { user: string; known: string[] }) {
  const router = useRouter();
  const [repos, setRepos] = useState<Repo[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [busy, run] = useTransition();

  useEffect(() => {
    if (!user) return;
    let stale = false;
    fetchRepos(user).then(
      (list) => !stale && setRepos(list),
      (e: Error) => !stale && setError(e.message),
    );
    return () => {
      stale = true;
    };
  }, [user]);

  if (!user) {
    return (
      <EmptyState
        icon={GitBranchPlus}
        title="Add your GitHub link first"
        description="Projects are read from your public repositories, so the import needs to know who you are on GitHub."
        action={
          <Button asChild>
            <Link href="/admin/profile">Open Profile and contact</Link>
          </Button>
        }
      />
    );
  }
  if (!repos) {
    return (
      error ? (
        <Alert variant="destructive">
          <TriangleAlert aria-hidden="true" />
          <AlertTitle>GitHub didn&rsquo;t answer</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : (
        <Loading label={`Looking through ${user}'s repositories`}>
          <TableSkeleton rows={6} columns={2} />
        </Loading>
      )
    );
  }
  const fresh = repos.filter((r) => !known.includes(r.html_url.toLowerCase()));
  return (
    <>
      {error && (
        <p role="alert" className="mb-4 font-semibold text-pomegranate">
          {error}
        </p>
      )}
      {fresh.length === 0 ? (
        <EmptyState icon={CircleCheck} title="You're up to date" description={`All ${repos.length} public repositories are already on the site.`} />
      ) : (
        <>
          <ul className="divide-y divide-line rounded-lg bg-paper px-5 md:px-7">
            {fresh.map((r) => (
              <li key={r.html_url}>
                <label className="flex cursor-pointer items-start gap-4 py-4">
                  <input
                    type="checkbox"
                    className="mt-1.5 size-5 accent-cobalt"
                    checked={picked.includes(r.html_url)}
                    onChange={(e) => setPicked(e.target.checked ? [...picked, r.html_url] : picked.filter((u) => u !== r.html_url))}
                  />
                  <span>
                    <span className="font-bold">{r.name}</span>
                    <span className="block text-base text-ink-soft">
                      {[r.description, r.language, r.fork && "Fork", `Created ${r.created_at.slice(0, 7)}`].filter(Boolean).join(". ")}
                    </span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <button
            type="button"
            disabled={busy || picked.length === 0}
            className="btn btn-solid mt-6 disabled:opacity-45"
            onClick={() =>
              run(async () => {
                const result = await importRepos(fresh.filter((r) => picked.includes(r.html_url)));
                if (result.ok) router.push("/admin/projects?show=drafts");
                else setError(result.message);
              })
            }
          >
            {busy ? "Importing" : picked.length ? `Import ${picked.length} as ${picked.length === 1 ? "a draft" : "drafts"}` : "Import as drafts"}
          </button>
        </>
      )}
    </>
  );
}
