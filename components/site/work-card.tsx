import Image from "next/image";
import Link from "next/link";
import { ViewTransition, type CSSProperties } from "react";
import type { ProjectCard } from "@/lib/projects";

type CoverProps = {
  project: Pick<ProjectCard, "slug" | "title" | "cover" | "tile">;
  sizes: string;
  priority?: boolean;
  className?: string;
};

export function Cover({ project, sizes, priority, className = "" }: CoverProps) {
  return (
    <ViewTransition name={`cover-${project.slug}`} share="cover" default="none">
      <div className={`cover sheen relative aspect-[16/10] overflow-hidden bg-line ${className}`}>
        {project.cover ? (
          <Image src={project.cover} alt={`${project.title} screens`} fill quality={90} sizes={sizes} priority={priority} className="object-cover" />
        ) : (
          // Drawn on request and already tiny, so there's nothing for the image optimiser to do.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={project.tile} alt="" loading={priority ? "eager" : "lazy"} className="absolute inset-0 size-full object-cover" />
        )}
      </div>
    </ViewTransition>
  );
}

/** A picture lying on one coloured sheet for each layer. The sheets slide out on hover. */
export function Sheets({ layers, children, className = "", cursor }: { layers: string[]; children: React.ReactNode; className?: string; cursor?: string }) {
  return (
    <div data-cursor={cursor} className={`sheets ${className}`} style={{ "--n": layers.length } as CSSProperties}>
      {layers.map((l) => (
        <span key={l} className="sheet" data-layer={l} />
      ))}
      <div className="sheet-top">{children}</div>
    </div>
  );
}

type CardProps = { project: ProjectCard; size?: "sm" | "md"; sizes: string; priority?: boolean; as?: "h2" | "h3" };

export function WorkCard({ project, size = "md", sizes, priority, as: Title = "h3" }: CardProps) {
  return (
    <Link href={`/work/${project.slug}`} className="lift block" data-tilt>
      <Sheets layers={project.layers} className="tilt" cursor="View project">
        <Cover project={project} sizes={sizes} priority={priority} />
      </Sheets>
      <Title className={`display-sm mt-7 ${size === "sm" ? "text-xl" : "text-2xl md:text-3xl"}`}>
        <span className="underline-grow">{project.title}</span>
      </Title>
      <p className={`mt-1.5 max-w-[46ch] text-ink-soft ${size === "sm" ? "text-base" : ""}`}>{project.tagline}</p>
    </Link>
  );
}

/** One wide panel in the pile of selected work. */
export function WorkPanel({ project, role, priority }: { project: ProjectCard; role: string; priority?: boolean }) {
  return (
    <Link href={`/work/${project.slug}`} className="lift grid items-center gap-x-12 gap-y-7 p-5 sm:p-8 lg:min-h-[34rem] lg:grid-cols-[1fr_1.55fr] lg:p-10" data-tilt>
      <div className="order-2 lg:order-1 lg:pl-2">
        <h3 className="display text-4xl md:text-6xl">
          <span className="underline-grow pb-1">{project.title}</span>
        </h3>
        <p className="mt-5 max-w-[30ch] text-xl leading-snug md:text-2xl md:leading-snug">{project.tagline}</p>
        {role && <p className="mt-5 hidden max-w-[42ch] text-base text-ink-soft md:block">{role}</p>}
        <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-1.5 text-base font-semibold">
          {project.stack.map((s) => (
            <li key={s.layer} data-layer={s.layer} className="inline-flex items-center gap-2">
              <span className="size-3 rounded-sm bg-(--c)" aria-hidden="true" />
              {s.tool}
            </li>
          ))}
        </ul>
      </div>
      <Sheets layers={project.layers} className="tilt order-1 lg:order-2" cursor="View project">
        <Cover project={project} sizes="(max-width: 1024px) 90vw, 56vw" priority={priority} />
      </Sheets>
    </Link>
  );
}
