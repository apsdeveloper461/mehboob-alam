import Image from "next/image";
import Link from "next/link";
import { ViewTransition, type CSSProperties } from "react";
import type { ProjectCard } from "@/lib/projects";

export function Cover({ project, sizes, priority }: { project: Pick<ProjectCard, "slug" | "title" | "cover" | "tile">; sizes: string; priority?: boolean }) {
  return (
    <ViewTransition name={`cover-${project.slug}`} share="cover" default="none">
      <div className="relative aspect-[16/10] overflow-hidden bg-line">
        {project.cover ? (
          <Image src={project.cover} alt={`${project.title} screens`} fill sizes={sizes} priority={priority} className="object-cover" />
        ) : (
          // Drawn on request and already tiny, so there's nothing for the image optimiser to do.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={project.tile} alt="" loading={priority ? "eager" : "lazy"} className="absolute inset-0 size-full object-cover" />
        )}
      </div>
    </ViewTransition>
  );
}

export function Sheets({ layers, children, className = "" }: { layers: string[]; children: React.ReactNode; className?: string }) {
  return (
    <div className={`sheets ${className}`} style={{ "--n": layers.length } as CSSProperties}>
      {layers.map((l) => (
        <span key={l} className="sheet" data-layer={l} />
      ))}
      <div className="sheet-top">{children}</div>
    </div>
  );
}

export function WorkCard({ project, size = "md", sizes, priority }: { project: ProjectCard; size?: "sm" | "md" | "lg"; sizes: string; priority?: boolean }) {
  const title = { sm: "text-xl", md: "text-2xl", lg: "text-3xl md:text-4xl" }[size];
  return (
    <Link href={`/work/${project.slug}`} className="lift block">
      <Sheets layers={project.layers}>
        <Cover project={project} sizes={sizes} priority={priority} />
      </Sheets>
      <h3 className={`display-sm mt-6 ${title}`}>{project.title}</h3>
      <p className={`mt-1.5 max-w-[46ch] text-ink-soft ${size === "sm" ? "text-base" : ""}`}>{project.tagline}</p>
    </Link>
  );
}
