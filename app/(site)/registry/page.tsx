import type { Metadata } from "next";
import { CopyButton } from "@/components/blocks/actions";
import { Heading } from "@/components/site/heading";
import { SITE_URL } from "@/lib/site";
import registry from "@/registry.json";

const TITLE = "My component kit, ready to install";
const DESCRIPTION = "The shadcn/ui components, forms and page blocks this site is built with, in its own colours. Install any of them into a Next.js app with one command.";

export const metadata: Metadata = {
  title: "Component kit",
  description: DESCRIPTION,
  alternates: { canonical: "/registry" },
  openGraph: { type: "website", url: "/registry", title: TITLE, description: DESCRIPTION },
};

const KINDS: Record<string, string> = {
  "registry:ui": "Component",
  "registry:lib": "Helpers",
  "registry:component": "Component set",
  "registry:block": "Blocks",
};

const add = (name: string) => `npx shadcn@latest add ${SITE_URL}/registry/${name}.json`;
const SETUP = JSON.stringify({ registries: { "@mehboob": `${SITE_URL}/registry/{name}.json` } }, null, 2);

/** A command with a copy button. Commands are long URLs, so they break anywhere rather than overflow. */
function Command({ text, what }: { text: string; what: string }) {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-line bg-paper py-2 pl-4 pr-2">
      <code className="min-w-0 flex-1 break-all py-1 font-mono text-sm">{text}</code>
      <CopyButton text={text} variant="ghost" size="sm" aria-label={`Copy the command for ${what}`} />
    </div>
  );
}

export default function RegistryPage() {
  // The theme and the whole kit are the two steps above; the list is for taking single pieces.
  const items = registry.items.filter((i) => i.name !== "kit" && i.name !== "theme");
  return (
    <>
      <section className="shell pb-14 pt-10 md:pb-20 md:pt-16">
        <Heading as="h1" className="display max-w-[16ch] text-[clamp(2.6rem,11vw,3.6rem)] md:text-8xl">
          {TITLE}
        </Heading>
        <p className="mt-7 max-w-[48ch] text-xl leading-relaxed md:text-2xl md:leading-relaxed" data-reveal>
          The shadcn/ui pieces this site and its admin are built with, in the same colours. Each one is copied into your project as source code, so you can change anything.
        </p>
        <ol className="mt-9 flex max-w-3xl flex-col gap-6" data-reveal>
          <li className="flex flex-col gap-3">
            <p className="font-semibold">1. In a Next.js app that already uses shadcn/ui, add the colours:</p>
            <Command text={add("theme")} what="the theme" />
          </li>
          <li className="flex flex-col gap-3">
            <p className="font-semibold">2. Then add the whole kit, and say yes when it asks to replace the button:</p>
            <Command text={add("kit")} what="the whole kit" />
          </li>
        </ol>
      </section>

      <section aria-labelledby="items-heading">
        <div className="shell">
          <h2 id="items-heading" className="display-sm text-3xl md:text-5xl" data-reveal>
            Or take only what you need
          </h2>
        </div>
        <ul className="mt-8 border-b border-line md:mt-12">
          {items.map((item) => (
            <li key={item.name} className="border-t border-line">
              <div className="shell grid gap-x-12 gap-y-4 py-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] md:py-10" data-reveal>
                <div>
                  <p className="text-ink-soft">{KINDS[item.type] ?? "Item"}</p>
                  <h3 className="display-sm mt-1 text-3xl">{item.title}</h3>
                  <p className="mt-3 max-w-[46ch] text-lg text-ink-soft">{item.description}</p>
                </div>
                <div className="flex min-w-0 flex-col justify-center gap-2">
                  <Command text={add(item.name)} what={item.title} />
                </div>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="setup-heading" className="shell pb-24 pt-20 md:pb-32 md:pt-28">
        <h2 id="setup-heading" className="display-sm text-3xl md:text-5xl" data-reveal>
          Shorter commands
        </h2>
        <p className="mt-5 max-w-[52ch] text-lg text-ink-soft" data-reveal>
          Add this to your project&apos;s components.json, then install with <code className="font-mono text-ink">npx shadcn@latest add @mehboob/button</code>.
        </p>
        <pre className="mt-6 max-w-3xl overflow-x-auto rounded-lg border border-line bg-paper p-4 font-mono text-sm" data-reveal>
          {SETUP}
        </pre>
        <p className="mt-6 max-w-[52ch] text-lg text-ink-soft" data-reveal>
          Dark mode uses shadcn&apos;s usual <code className="font-mono text-ink">.dark</code> class. The theme expects Tailwind CSS v4.
        </p>
      </section>
    </>
  );
}
