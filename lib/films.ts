/**
 * Short narrated films that introduce a project. The files sit next to the project's pictures:
 * public/projects/<slug>/film.mp4 (with sound), film-small.mp4 (silent) and film.vtt.
 * The project's own cover is the picture people see before a film plays.
 */
const SECONDS: Record<string, number> = {
  "mama-and-mini": 28,
  feastpop: 28,
  "chalkscript-ai": 30,
  rasulsa: 25,
  "khata-circle": 23,
  lingualatvia: 27,
  prodexa: 26,
  "caption-crafter": 23,
  "the-adorners-website": 25,
};

/** The day the films went on the site. Search engines ask for it. */
export const FILMS_ADDED = "2026-12-26T12:00:00+05:00";

export type Film = {
  src: string;
  /** Silent and light, for cards. */
  small: string;
  captions: string;
  seconds: number;
  /** The length as a clock shows it, like 0:28. */
  length: string;
};

export function filmOf(slug: string): Film | null {
  const seconds = SECONDS[slug];
  if (!seconds) return null;
  const at = `/projects/${slug}/film`;
  return {
    src: `${at}.mp4`,
    small: `${at}-small.mp4`,
    captions: `${at}.vtt`,
    seconds,
    length: `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`,
  };
}
