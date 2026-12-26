import Image from "next/image";
import Link from "next/link";
import { ViewTransition, type CSSProperties } from "react";
import type { ProjectCard } from "@/lib/projects";
import { FilmPeek } from "./film";
import { FlipShots } from "./flip-shots";

type CoverProps = {
  project: Pick<ProjectCard, "slug" | "title" | "cover" | "tile">;
  sizes: string;
  priority?: boolean;
  className?: string;
  /** Screens to flip through while the card is hovered. */
  shots?: string[];
  /** Plays silently while the card is hovered, instead of the screens. */
  film?: ProjectCard["film"];
};

export function CoverPicture({ project, sizes, priority }: Pick<CoverProps, "project" | "sizes" | "priority">) {
  return project.cover ? (
    <Image src={project.cover} alt={`${project.title} screens`} fill quality={90} sizes={sizes} priority={priority} className="object-cover" />
  ) : (
    // Drawn on request and already tiny, so there's nothing for the image optimiser to do.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={project.tile} alt="" loading={priority ? "eager" : "lazy"} className="absolute inset-0 size-full object-cover" />
  );
}

export function Cover({ project, sizes, priority, className = "", shots, film }: CoverProps) {
  return (
    <ViewTransition name={`cover-${project.slug}`} share="cover" default="none">
      <div className={`cover sheen relative aspect-[16/10] overflow-hidden bg-line ${className}`}>
        <CoverPicture project={project} sizes={sizes} priority={priority} />
        {film ? <FilmPeek film={film} /> : shots && shots.length > 1 && <FlipShots shots={shots} sizes={sizes} />}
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
      <Sheets layers={project.layers} className="tilt" cursor={project.film ? undefined : "View project"}>
        <Cover project={project} sizes={sizes} priority={priority} shots={project.shots} film={project.film} />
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
    <Link href={`/work/${project.slug}`} className="lift grid items-center gap-x-12 gap-y-6 p-4 pb-7 sm:p-8 lg:min-h-[34rem] lg:grid-cols-[1fr_1.55fr] lg:p-10" data-tilt>
      <div className="order-2 min-w-0 px-1.5 lg:order-1 lg:pl-2">
        <h3 className="display text-[clamp(1.9rem,8.6vw,2.6rem)] md:text-6xl lg:text-[clamp(2.75rem,4.4vw,3.75rem)]">
          <span className="underline-grow pb-1">{project.title}</span>
        </h3>
        <p className="mt-4 max-w-[34ch] text-lg leading-snug sm:text-xl md:mt-5 md:text-2xl md:leading-snug">{project.tagline}</p>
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
      <Sheets layers={project.layers} className="tilt order-1 lg:order-2" cursor={project.film ? undefined : "View project"}>
        <Cover project={project} sizes="(max-width: 1024px) 90vw, 56vw" priority={priority} shots={project.shots} film={project.film} />
      </Sheets>
    </Link>
  );
}
