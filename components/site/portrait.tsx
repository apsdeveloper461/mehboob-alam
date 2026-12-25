import Image from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";
import type { ProjectCard } from "@/lib/projects";

const SHEETS = ["services", "data", "api", "interface"];
/** Where the small project pictures float around the photo, clear of the face. */
const SPOTS = [
  { place: "-left-[4%] bottom-[3%] md:-left-[9%]", depth: 3.4, wait: "-1.5s" },
  { place: "-right-[3%] bottom-[19%] md:-right-[8%]", depth: -2.6, wait: "-4s" },
];

/** The photo on top of the four layers, with recent work floating in front. */
export function Portrait({ photo, alt, work }: { photo: string; alt: string; work: ProjectCard[] }) {
  return (
    <div className="portrait" data-tilt>
      {SHEETS.map((layer, i) => (
        <span key={layer} data-layer={layer} className="portrait-sheet" style={{ "--d": SHEETS.length - i } as CSSProperties} />
      ))}
      <div className="portrait-photo">
        <Image src={photo} alt={alt} fill priority quality={90} sizes="(max-width: 640px) 84vw, 28rem" className="object-cover object-top" />
      </div>
      {work.slice(0, SPOTS.length).map((p, i) => (
        <Link
          key={p.slug}
          href={`/work/${p.slug}`}
          className={`portrait-mini ${SPOTS[i].place}`}
          style={{ "--depth": SPOTS[i].depth, "--wait": SPOTS[i].wait } as CSSProperties}
        >
          <span className="relative aspect-[16/10]">
            <Image src={p.cover} alt={p.title} fill quality={90} sizes="14rem" className="object-cover" />
          </span>
        </Link>
      ))}
    </div>
  );
}
