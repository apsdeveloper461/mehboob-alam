"use client";

import { z } from "zod";
import { saveSection } from "@/app/admin/actions";
import { LAYER_LABELS, LAYERS, sectionSchemas, type Content, type Experience } from "@/lib/content/schema";
import { Editor, Lines, SelectField, SwitchField, TagsField, TextArea, TextField, useField } from "./form";
import { FileField } from "./media";
import { Panel } from "./panel";
import { Sortable } from "./sortable";

type Props<K extends keyof typeof sectionSchemas> = { initial: Content[K]; base: string };

export function ProfileEditor({ initial, base }: Props<"profile">) {
  return (
    <Editor initial={initial} base={base} schema={sectionSchemas.profile} save={(b, v) => saveSection("profile", b, v)}>
      <Panel title="Top of the home page">
        <div className="grid gap-5 md:grid-cols-2">
          <TextField path="name" label="Name" />
          <TextField path="headline" label="Headline" hint="Continues your name, and the last word gets its own line." />
          <TextField path="nameUrdu" label="Name in Urdu" hint="Shown in the footer." />
          <TextField path="role" label="Job title" hint="Used by search engines." />
        </div>
        <TextArea path="intro" label="Introduction" rows={3} />
      </Panel>
      <Panel title="About">
        <TextArea path="about" label="About text" rows={8} hint="Leave an empty line to start a new paragraph." />
        <TagsField path="focus" label="Main areas of work" />
        <FileField path="photo" label="Photo" preview="aspect-[10/11] w-40" />
        <TextField path="photoAlt" label="Photo description" hint="Read out to people who can't see the photo." />
        <FileField path="cv" label="CV" kind="pdf" hint="Adds a Download CV button. PDF, up to 4 MB." />
      </Panel>
      <Panel title="Contact">
        <div className="grid gap-5 md:grid-cols-2">
          <TextField path="email" label="Email" type="email" />
          <TextField path="phone" label="Phone" type="tel" hint="Leave empty to hide it." />
          <TextField path="location" label="Location" />
          <TextField path="availability" label="Availability" hint="Shown above the contact form." />
        </div>
        <SwitchField path="available" label="Available for work" hint="Turn off to hide the availability line." />
        <Socials />
      </Panel>
    </Editor>
  );
}

function Socials() {
  const [items, set] = useField<Content["profile"]["socials"]>("socials");
  return (
    <div>
      <h3 className="mb-3 text-base font-semibold">Links to other profiles</h3>
      <Sortable items={items} onChange={set} noun="link" label={(s) => s.label} create={() => ({ label: "", url: "https://" })} max={10}>
        {(_, i) => (
          <div className="grid gap-3 sm:grid-cols-[1fr_2fr]">
            <TextField path={`socials.${i}.label`} label="Name" />
            <TextField path={`socials.${i}.url`} label="Address" />
          </div>
        )}
      </Sortable>
    </div>
  );
}

// The form edits objects, so sections that are plain lists are held under "items".
type Wrapped<T> = { items: T };
const wrapped = {
  experience: z.object({ items: sectionSchemas.experience }),
  services: z.object({ items: sectionSchemas.services }),
};
const issuesUnder = (r: Awaited<ReturnType<typeof saveSection>>) =>
  !r.ok && r.issues ? { ...r, issues: Object.fromEntries(Object.entries(r.issues).map(([k, v]) => [`items.${k}`, v])) } : r;

export function ExperienceEditor({ initial, base, today }: Props<"experience"> & { today: string }) {
  return (
    <Editor<Wrapped<Experience[]>>
      initial={{ items: initial }}
      base={base}
      schema={wrapped.experience}
      save={async (b, v) => issuesUnder(await saveSection("experience", b, v.items))}
    >
      <ExperienceList today={today} />
    </Editor>
  );
}

function ExperienceList({ today }: { today: string }) {
  const [items, set] = useField<Experience[]>("items");
  return (
    <Panel title="Jobs, leadership and education" hint="The chart on the home page is drawn from these dates.">
      <Sortable
        items={items}
        onChange={set}
        noun="entry"
        label={(e) => e.role}
        addLabel="Add an entry"
        max={60}
        create={() => ({ id: crypto.randomUUID().slice(0, 8), role: "", org: "", type: "work" as const, start: today, end: "", location: "", points: [] })}
      >
        {(_, i) => (
          <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <TextField path={`items.${i}.role`} label="Role or degree" />
              <TextField path={`items.${i}.org`} label="Organisation" />
            </div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <SelectField path={`items.${i}.type`} label="Type" options={[["work", "Work"], ["leadership", "Leadership"], ["education", "Education"]]} />
              <TextField path={`items.${i}.start`} label="Start" type="month" />
              <TextField path={`items.${i}.end`} label="End" type="month" hint="Empty means now." />
              <TextField path={`items.${i}.location`} label="Place" />
            </div>
            <Lines path={`items.${i}.points`} label="What you did" hint="One point per line." />
          </div>
        )}
      </Sortable>
    </Panel>
  );
}

export function SkillsEditor({ initial, base }: Props<"skills">) {
  return (
    <Editor initial={initial} base={base} schema={sectionSchemas.skills} save={(b, v) => saveSection("skills", b, v)}>
      <Panel title="Skills by layer" hint="Each layer is one coloured band on the home page. An empty layer is hidden.">
        {LAYERS.map((l) => (
          <div key={l} data-layer={l} className="border-l-6 border-(--c) pl-4">
            <TagsField path={l} label={LAYER_LABELS[l]} />
          </div>
        ))}
      </Panel>
    </Editor>
  );
}

export function ServicesEditor({ initial, base }: Props<"services">) {
  return (
    <Editor<Wrapped<Content["services"]>> initial={{ items: initial }} base={base} schema={wrapped.services} save={async (b, v) => issuesUnder(await saveSection("services", b, v.items))}>
      <ServicesList />
    </Editor>
  );
}

function ServicesList() {
  const [items, set] = useField<Content["services"]>("items");
  return (
    <Panel title="Services" hint="Shown on the home page and in the contact form. Remove them all to hide the section.">
      <Sortable items={items} onChange={set} noun="service" label={(s) => s.title} addLabel="Add a service" create={() => ({ title: "", body: "" })} max={12}>
        {(_, i) => (
          <div className="space-y-4">
            <TextField path={`items.${i}.title`} label="Service" />
            <TextArea path={`items.${i}.body`} label="Description" rows={2} />
          </div>
        )}
      </Sortable>
    </Panel>
  );
}

export function CopyEditor({ initial, base }: Props<"copy">) {
  return (
    <Editor initial={initial} base={base} schema={sectionSchemas.copy} save={(b, v) => saveSection("copy", b, v)}>
      <Panel title="Home page headings">
        <div className="grid gap-5 md:grid-cols-2">
          <TextField path="workHeading" label="Selected work" />
          <TextField path="experienceHeading" label="Experience" />
          <TextField path="skillsHeading" label="Skills" />
          <TextField path="servicesHeading" label="Services" />
          <TextField path="aboutHeading" label="About" />
        </div>
      </Panel>
      <Panel title="Line under each layer">
        <div className="grid gap-5 md:grid-cols-2">
          {LAYERS.map((l) => (
            <TextField key={l} path={`layerLines.${l}`} label={LAYER_LABELS[l]} />
          ))}
        </div>
      </Panel>
      <Panel title="Contact section">
        <TextField path="contactHeading" label="Heading" />
        <TextArea path="contactThanks" label="Message after someone writes to you" rows={2} />
      </Panel>
      <Panel title="All work page">
        <TextField path="allWorkHeading" label="Heading" />
        <TextArea path="allWorkIntro" label="Introduction" rows={2} />
      </Panel>
    </Editor>
  );
}

export function SeoEditor({ initial, base, site }: Props<"seo"> & { site: string }) {
  return (
    <Editor initial={initial} base={base} schema={sectionSchemas.seo} save={(b, v) => saveSection("seo", b, v)}>
      <Panel title="Home page in search results" hint="Project pages write their own title and description from the project's details.">
        <SearchPreview site={site} />
        <TextField path="title" label="Page title" counter={60} />
        <TextArea path="description" label="Description" rows={3} counter={155} />
        <TagsField path="keywords" label="Keywords" />
      </Panel>
      <Panel title="Google Search Console" hint="Shows which searches bring people here, and lets you ask Google to read the site again. Add the site at search.google.com/search-console, choose the HTML tag method, and paste the tag or its code here.">
        <TextField path="googleCode" label="Verification code" />
      </Panel>
    </Editor>
  );
}

function SearchPreview({ site }: { site: string }) {
  const [title] = useField("title");
  const [description] = useField("description");
  return (
    <div data-theme="light" className="max-w-2xl rounded-md border border-line bg-white p-5" aria-label="Preview of the search result">
      <p className="text-sm text-[#4d5156]">{site}</p>
      <p className="mt-1 truncate text-xl text-[#1a0dab]">{title || "Page title"}</p>
      <p className="mt-1 line-clamp-2 text-base text-[#474747]">{description || "Description"}</p>
    </div>
  );
}
