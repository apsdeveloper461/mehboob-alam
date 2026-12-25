import Link from "next/link";
import type { Tool } from "@/lib/tools";

/** Links to the pages that gather every project made with one tool. */
export function ToolLinks({ tools, label }: { tools: Tool[]; label: string }) {
  if (!tools.length) return null;
  return (
    <nav aria-label={label}>
      <ul className="flex flex-wrap gap-2">
        {tools.map((t) => (
          <li key={t.slug}>
            <Link href={`/work/with/${t.slug}`} className="roll-host inline-flex min-h-10 items-center gap-2 rounded-md bg-paper px-3.5 text-base font-semibold transition-shadow hover:shadow-[inset_0_0_0_2px_var(--color-cobalt)]">
              {t.name} <span className="font-normal text-ink-soft">{t.projects.length}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
