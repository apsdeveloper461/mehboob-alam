import { LAYERS, type LayerKey, type Project } from "./content/schema";
import { filmOf, type ProjectFilm } from "./films";
import { tileUrl } from "./tiles";

export const layersOf = (p: Project): LayerKey[] => LAYERS.filter((l) => p.layers[l].tools.length > 0);

export const toolsOf = (p: Project): string[] => [...new Set(LAYERS.flatMap((l) => p.layers[l].tools))];

/** Phone screenshots are named "mobile", and are shown in a phone frame. */
export const isPhoneShot = (src: string) => /(^|[/-])mobile[^/]*$/.test(src);

export const tileFor = (p: Project) => tileUrl(/^[a-z0-9-]+$/.test(p.slug) ? p.slug : "new", layersOf(p));

/** The slim version of a project that listings need, so pages don't ship every description. */
export type ProjectCard = {
  slug: string;
  title: string;
  tagline: string;
  kind: Project["kind"];
  date: string;
  cover: string;
  tile: string;
  layers: LayerKey[];
  tools: string[];
  /** The main tool in each layer. */
  stack: { layer: LayerKey; tool: string }[];
  live: boolean;
  isFork: boolean;
  /** Up to three wide screens, for the preview on hover. */
  shots: string[];
  film: ProjectFilm | null;
};

export const toCard = (p: Project): ProjectCard => ({
  slug: p.slug,
  title: p.title,
  tagline: p.tagline,
  kind: p.kind,
  date: p.date,
  cover: p.cover,
  tile: tileFor(p),
  layers: layersOf(p),
  tools: toolsOf(p),
  stack: layersOf(p).map((layer) => ({ layer, tool: p.layers[layer].tools[0] })),
  live: Boolean(p.live),
  isFork: p.isFork,
  shots: p.gallery
    .map((g) => g.src)
    .filter((src) => !isPhoneShot(src))
    .slice(0, 3),
  film: filmOf(p.slug),
});
