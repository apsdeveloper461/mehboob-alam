"use client";

import { useMotionValue } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { deleteProject, saveProject } from "@/app/admin/actions";
import { LayerStack } from "@/components/site/layer-stack";
import { KIND_LABELS, KINDS, LAYER_LABELS, LAYERS, projectSchema, type LayerKey, type Project } from "@/lib/content/schema";
import { layersOf, tileFor } from "@/lib/projects";
import { Editor, Field, inputClass, Lines, SelectField, SwitchField, TagsField, TextArea, TextField, useField, useForm } from "./form";
import { DropZone, FileField } from "./media";
import { Panel } from "./panel";
import { Sortable } from "./sortable";

export function ProjectEditor({ project, base, isNew }: { project: Project; base: string; isNew?: boolean }) {
  return (
    <Editor
      initial={project}
      base={base}
      schema={projectSchema}
      isNew={isNew}
      saveLabel={isNew ? "Create project" : "Save changes"}
      save={(b, value) => saveProject(isNew ? null : project.slug, b, value)}
      actions={isNew ? null : <Actions slug={project.slug} />}
    >
      <div className="grid gap-x-8 2xl:grid-cols-[1fr_26rem]">
        <div className="min-w-0">
          <Panel title="Basics">
            <TitleAndSlug isNew={isNew} />
            <TextField path="tagline" label="One-line summary" hint="Shown on the card and in search results." counter={110} />
            <div className="grid gap-5 sm:grid-cols-2">
              <SelectField path="kind" label="Type" options={KINDS.map((k) => [k, KIND_LABELS[k]])} />
              <TextField path="date" label="Started" type="month" />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <SwitchField path="published" label="Published" hint="Visible on the site." />
              <SwitchField path="featured" label="Selected work" hint="The first eight show on the home page." />
              <SwitchField path="inHero" label="In the 3D stack" hint="The first six can be taken apart at the top of the home page." />
              <SwitchField path="isFork" label="Forked repository" hint="Says so on the project page." />
            </div>
          </Panel>
          <Panel title="Story">
            <TextArea path="description" label="Description" rows={7} hint="Leave an empty line to start a new paragraph." />
            <TextArea path="role" label="Your part" rows={2} />
            <Lines path="features" label="What it does" hint="One feature per line." rows={5} />
          </Panel>
          <Panel title="Pictures">
            <FileField path="cover" label="Cover" hint="Best at 1600 by 1000. Without one, the project gets its own tile pattern." />
            <GalleryFields />
          </Panel>
          <Panel title="Layers" hint="These become the coloured sheets. A layer with no tools is left out.">
            {LAYERS.map((l) => (
              <div key={l} data-layer={l} className="space-y-3 border-l-6 border-(--c) pl-4">
                <TagsField path={`layers.${l}.tools`} label={`${LAYER_LABELS[l]} tools`} />
                <TextField path={`layers.${l}.note`} label={`What the ${l === "api" ? "API" : l} layer does`} />
              </div>
            ))}
          </Panel>
          <Panel title="Links">
            <div className="grid gap-5 sm:grid-cols-2">
              <TextField path="live" label="Live site" placeholder="https://" />
              <TextField path="video" label="YouTube video" placeholder="https://" />
            </div>
            <RepoFields />
            <FileField path="docs" label="Report" kind="pdf" />
          </Panel>
        </div>
        <LivePreview />
      </div>
    </Editor>
  );
}

const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);

function TitleAndSlug({ isNew }: { isNew?: boolean }) {
  const [title, setTitle, titleError] = useField("title");
  const [slug, setSlug] = useField("slug");
  const [ownSlug, setOwnSlug] = useState(!isNew);
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <Field id="title" label="Title" error={titleError}>
        <input
          id="title"
          value={title}
          aria-invalid={Boolean(titleError)}
          className={inputClass}
          onChange={(e) => {
            setTitle(e.target.value);
            if (!ownSlug) setSlug(slugify(e.target.value));
          }}
        />
      </Field>
      <div onInput={() => setOwnSlug(true)}>
        <TextField path="slug" label="Page address" hint={isNew ? `/work/${slug}` : "Changing this breaks links people have already shared."} />
      </div>
    </div>
  );
}

function GalleryFields() {
  const [gallery, set] = useField<Project["gallery"]>("gallery");
  return (
    <div>
      <h3 className="mb-1 text-base font-semibold">Screenshots</h3>
      <p className="mb-3 text-sm text-ink-soft">The first one is the top sheet of the 3D stack.</p>
      <Sortable items={gallery} onChange={set} noun="screenshot" label={(g) => g.alt} max={20}>
        {(g, i) => (
          <div className="flex flex-wrap gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={g.src} alt="" loading="lazy" className="h-24 w-38 bg-line object-cover object-top" />
            <TextField path={`gallery.${i}.alt`} label="Description" hint="Used as the caption, and read out to people who can't see it." className="min-w-56 flex-1" />
          </div>
        )}
      </Sortable>
      {gallery.length < 20 && (
        <DropZone className="mt-3" accept="image/*" multiple onDone={(srcs) => set([...gallery, ...srcs.map((src) => ({ src, alt: "" }))].slice(0, 20))} />
      )}
    </div>
  );
}

function RepoFields() {
  const [repos, set] = useField<Project["repos"]>("repos");
  return (
    <div>
      <h3 className="mb-3 text-base font-semibold">GitHub repositories</h3>
      <Sortable items={repos} onChange={set} noun="repository" label={(r) => r.label} addLabel="Add a repository" create={() => ({ label: "Code", url: "https://github.com/" })} max={8}>
        {(_, i) => (
          <div className="grid gap-3 sm:grid-cols-[1fr_2fr]">
            <TextField path={`repos.${i}.label`} label="Name" />
            <TextField path={`repos.${i}.url`} label="Address" />
          </div>
        )}
      </Sortable>
    </div>
  );
}

/** The real site components, fed by the form as you type. */
function LivePreview() {
  const { value } = useForm();
  const project = value as Project;
  const [active, setActive] = useState<LayerKey | null>(null);
  const spread = useMotionValue(1);
  const layers = layersOf(project);
  const tile = tileFor(project);
  const picture = project.cover || tile;
  return (
    <aside aria-label="Live preview" className="hidden 2xl:block">
      <div className="sticky top-8 space-y-6">
        <h2 className="text-xl font-bold">Live preview</h2>
        <div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={picture} alt="" className="aspect-[16/10] w-full bg-line object-cover" />
          <p className="display-sm mt-4 text-2xl">{project.title || "Title"}</p>
          <p className="mt-1 text-base text-ink-soft">{project.tagline || "One-line summary"}</p>
        </div>
        {layers.length > 0 && (
          <LayerStack
            layers={project.layers}
            screen={{ src: project.gallery[0]?.src || project.cover || tile, alt: "" }}
            tile={tile}
            active={active}
            onSelect={setActive}
            spread={spread}
            plain
          />
        )}
      </div>
    </aside>
  );
}

function Actions({ slug }: { slug: string }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState("");
  if (asking) {
    return (
      <>
        <p className="font-semibold">{error || "Delete this project? You can bring it back from History."}</p>
        <button type="button" className="btn btn-line min-h-11 py-2" onClick={() => setAsking(false)}>
          Keep it
        </button>
        <button
          type="button"
          className="btn min-h-11 bg-pomegranate py-2 text-white"
          onClick={async () => {
            const result = await deleteProject(slug);
            if (result.ok) router.replace("/admin/projects");
            else setError(result.message);
          }}
        >
          Delete project
        </button>
      </>
    );
  }
  return (
    <>
      <button type="button" className="link font-semibold text-pomegranate" onClick={() => setAsking(true)}>
        Delete
      </button>
      <Link href={`/admin/preview/${slug}`} target="_blank" className="link font-semibold">
        Preview page
      </Link>
    </>
  );
}
