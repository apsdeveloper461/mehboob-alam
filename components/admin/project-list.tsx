"use client";

import { ArrowDown, ArrowUp, FolderSearch, GripVertical, SearchIcon } from "lucide-react";
import { EmptyState } from "@/components/blocks/page";
import { Reorder, useDragControls } from "motion/react";
import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import { orderProjects, setProjectFlags } from "@/app/admin/actions";
import { KIND_LABELS, type Kind } from "@/lib/content/schema";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Button } from "@/components/ui/button";
import { formatMonth } from "@/lib/site";

export type Row = {
  slug: string;
  title: string;
  kind: Kind;
  date: string;
  picture: string;
  hasCover: boolean;
  published: boolean;
  featured: boolean;
  inHero: boolean;
};
type Flag = "published" | "featured" | "inHero";
type Show = "all" | "live" | "drafts" | "no-cover" | "featured";

const SHOWS: [Show, string][] = [
  ["all", "All"],
  ["live", "Live"],
  ["drafts", "Drafts"],
  ["featured", "Selected work"],
  ["no-cover", "Without a cover"],
];

const fits: Record<Show, (r: Row) => boolean> = {
  all: () => true,
  live: (r) => r.published,
  drafts: (r) => !r.published,
  featured: (r) => r.featured,
  "no-cover": (r) => !r.hasCover,
};

export function ProjectList({ rows: saved, start }: { rows: Row[]; start: Show }) {
  const [order, setOrder] = useState<string[] | null>(null);
  const [rows, patch] = useOptimistic(saved, (list, change: { slug: string } & Partial<Row>) => list.map((r) => (r.slug === change.slug ? { ...r, ...change } : r)));
  const [query, setQuery] = useState("");
  const [show, setShow] = useState<Show>(start);
  const [status, setStatus] = useState("");
  const [busy, run] = useTransition();

  const bySlug = new Map(rows.map((r) => [r.slug, r]));
  const slugs = (order ?? rows.map((r) => r.slug)).filter((s) => bySlug.has(s));
  const filtered = Boolean(query) || show !== "all";
  const visible = slugs.filter((s) => {
    const r = bySlug.get(s)!;
    return fits[show](r) && `${r.title} ${KIND_LABELS[r.kind]}`.toLowerCase().includes(query.toLowerCase());
  });

  const saveOrder = (next: string[]) => {
    setOrder(next);
    run(async () => {
      const result = await orderProjects(next);
      setStatus(result.ok ? "Order saved." : result.message);
      setOrder(null);
    });
  };
  const move = (slug: string, by: number) => {
    const next = [...slugs];
    const at = next.indexOf(slug);
    next.splice(at + by, 0, ...next.splice(at, 1));
    saveOrder(next);
  };
  const toggle = (slug: string, flag: Flag, value: boolean) =>
    run(async () => {
      patch({ slug, [flag]: value });
      const result = await setProjectFlags(slug, { [flag]: value });
      const { title } = bySlug.get(slug)!;
      setStatus(!result.ok ? result.message : flag !== "published" ? "Saved. The site is updated." : value ? `${title} is live.` : `${title} is now a draft.`);
    });

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center gap-x-6 gap-y-3">
        <InputGroup className="max-w-72">
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
          <InputGroupInput type="search" aria-label="Find a project" placeholder="Find a project" value={query} onChange={(e) => setQuery(e.target.value)} />
        </InputGroup>
        <div role="group" aria-label="Show" className="flex flex-wrap gap-x-5">
          {SHOWS.map(([key, label]) => (
            <button key={key} type="button" aria-pressed={show === key} onClick={() => setShow(key)} className="border-b-[3px] border-transparent py-1.5 text-base font-semibold text-ink-soft hover:text-ink aria-pressed:border-ink aria-pressed:text-ink">
              {label} <span className="font-normal">{rows.filter(fits[key]).length}</span>
            </button>
          ))}
        </div>
        <p role="status" className="ml-auto text-base text-ink-soft">
          {busy ? "Saving" : status}
        </p>
      </div>
      {filtered && visible.length > 1 && <p className="mb-3 text-sm text-ink-soft">Show all projects to change their order.</p>}
      {visible.length === 0 ? (
        <EmptyState icon={FolderSearch} title="No projects match" description="Try another filter, or show all projects." />
      ) : (
        <Reorder.Group axis="y" values={visible} onReorder={(next) => !filtered && setOrder(next)} className="space-y-2">
          {visible.map((slug, i) => (
            <Item
              key={slug}
              row={bySlug.get(slug)!}
              sortable={!filtered}
              first={i === 0}
              last={i === visible.length - 1}
              onDrop={() => order && saveOrder(order)}
              onMove={(by) => move(slug, by)}
              onToggle={(flag, value) => toggle(slug, flag, value)}
              busy={busy}
            />
          ))}
        </Reorder.Group>
      )}
    </div>
  );
}

const arrow = "flex h-6 w-8 items-center justify-center rounded text-ink-soft hover:bg-line hover:text-ink disabled:opacity-30";

function Item({ row, sortable, first, last, busy, onDrop, onMove, onToggle }: { row: Row; sortable: boolean; first: boolean; last: boolean; busy: boolean; onDrop: () => void; onMove: (by: number) => void; onToggle: (flag: Flag, value: boolean) => void }) {
  const controls = useDragControls();
  return (
    <Reorder.Item
      value={row.slug}
      dragListener={false}
      dragControls={controls}
      onDragEnd={onDrop}
      className="relative flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg bg-paper p-2.5 pr-5"
      whileDrag={{ zIndex: 5, boxShadow: "0 14px 34px rgb(18 32 90 / 0.22)" }}
    >
      {sortable && (
        <div className="flex items-center">
          <span aria-hidden="true" onPointerDown={(e) => controls.start(e)} className="flex h-12 w-7 cursor-grab touch-none items-center justify-center text-ink-soft active:cursor-grabbing">
            <GripVertical size={18} />
          </span>
          <span className="flex flex-col">
            <button type="button" className={arrow} disabled={first || busy} aria-label={`Move ${row.title} up`} onClick={() => onMove(-1)}>
              <ArrowUp size={15} />
            </button>
            <button type="button" className={arrow} disabled={last || busy} aria-label={`Move ${row.title} down`} onClick={() => onMove(1)}>
              <ArrowDown size={15} />
            </button>
          </span>
        </div>
      )}
      <Link href={`/admin/projects/${row.slug}`} className="group flex min-w-0 flex-[1_1_13rem] items-center gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={row.picture} alt="" loading="lazy" draggable={false} className="h-14 w-22 shrink-0 bg-line object-cover" />
        <span className="min-w-0">
          <span className="flex items-center gap-2">
            <span className="truncate font-bold group-hover:text-cobalt">{row.title}</span>
            {!row.published && <span className="shrink-0 rounded bg-saffron px-1.5 text-sm font-semibold text-night">Draft</span>}
          </span>
          <span className="block text-sm text-ink-soft">
            {KIND_LABELS[row.kind]}, {formatMonth(row.date)}
          </span>
        </span>
      </Link>
      <div className="flex flex-wrap gap-2">
        {!row.published && (
          <Button type="button" disabled={busy} aria-label={`Publish ${row.title}`} onClick={() => onToggle("published", true)}>
            Publish
          </Button>
        )}
        {(
          [
            ...(row.published ? ([["published", "Published"]] as const) : []),
            ["featured", "Selected"],
            ["inHero", "3D stack"],
          ] as const
        ).map(([flag, label]) => (
          <button
            key={flag}
            type="button"
            aria-pressed={row[flag]}
            aria-label={`${label}: ${row.title}`}
            disabled={busy}
            onClick={() => onToggle(flag, !row[flag])}
            className="min-h-9 rounded-md px-3 text-sm font-semibold text-ink-soft shadow-[inset_0_0_0_1.5px_var(--color-line)] transition-colors hover:text-ink aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:shadow-none disabled:pointer-events-none disabled:opacity-50"
          >
            {label}
          </button>
        ))}
      </div>
    </Reorder.Item>
  );
}
