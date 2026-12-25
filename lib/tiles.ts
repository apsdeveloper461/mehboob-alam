import type { LayerKey } from "./content/schema";

/** Small, repeatable random numbers, so a project always gets the same tile. */
function random(seed: string) {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

const f = (n: number) => Number(n.toFixed(2));

/** Eight-pointed star, the centre of the classic star-and-cross tiling. */
export function star(cx: number, cy: number, r: number, inner = 0.7654, turn = 0) {
  const points: string[] = [];
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8 + turn;
    const radius = i % 2 === 0 ? r : r * inner;
    points.push(`${f(cx + Math.cos(a) * radius)} ${f(cy + Math.sin(a) * radius)}`);
  }
  return `M${points.join("L")}Z`;
}

export const LAYER_HEX: Record<LayerKey, [base: string, deep: string]> = {
  interface: ["#2347c9", "#17308f"],
  api: ["#0f9d9a", "#0a6b6a"],
  data: ["#f4b223", "#b97c09"],
  services: ["#d23c5b", "#8f2039"],
};

export type TileShape = { d: string; fill: string };
export type TileArt = { width: number; height: number; background: string; shapes: TileShape[] };

/** A panel of star-and-cross tiles in the colours of a project's own layers. */
export function tileArt(seed: string, layers: LayerKey[], width = 640, height = 400): TileArt {
  const next = random(seed);
  const pick = <T,>(items: T[]) => items[Math.floor(next() * items.length)];
  const used = layers.length ? layers : (["interface"] as LayerKey[]);
  const ground = LAYER_HEX[used[0]];
  const accents = [...used.slice(1).map((l) => LAYER_HEX[l][0]), "#ffffff", ground[1]];
  const size = pick([80, 100, 133.34]);
  const motif = Math.floor(next() * 4);
  const mirror = next() > 0.5;
  const cols = Math.ceil(width / size) + 1;
  const rows = Math.ceil(height / size) + 1;
  // Colours repeat in a small block and mirror outward, the way a tiled wall is laid.
  const block = Array.from({ length: 9 }, () => [pick(accents), pick(accents), next()] as const);
  // Each pass sits on top of the one before. Within a pass nothing overlaps, so
  // everything of one colour can share a single path.
  const passes = [new Map<string, string>(), new Map<string, string>(), new Map<string, string>()];
  const add = (pass: number, fill: string, d: string) => passes[pass].set(fill, (passes[pass].get(fill) ?? "") + d);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const cx = x * size;
      const cy = y * size;
      const bx = mirror ? Math.abs((x % 4) - 2) : x % 3;
      const by = mirror ? Math.abs((y % 4) - 2) : y % 3;
      const [outer, core, chance] = block[by * 3 + bx];
      add(0, outer, star(cx, cy, size / 2));
      add(0, ground[1], star(cx + size / 2, cy + size / 2, size * 0.12, 0.5));
      if (motif !== 0) {
        const inner = outer === core ? ground[0] : core;
        add(1, inner, star(cx, cy, size * (motif === 1 ? 0.3 : 0.34), motif === 2 ? 0.45 : 0.7654, motif === 3 ? Math.PI / 8 : 0));
      }
      if (chance > 0.35) add(2, ground[0], star(cx, cy, size * 0.13));
    }
  }
  const shapes = passes.flatMap((pass) => [...pass].map(([fill, d]) => ({ fill, d })));
  return { width, height, background: ground[0], shapes };
}

export function tileSvg(seed: string, layers: LayerKey[], width?: number, height?: number) {
  const art = tileArt(seed, layers, width, height);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${art.width} ${art.height}" preserveAspectRatio="xMidYMid slice"><rect width="100%" height="100%" fill="${art.background}"/>${art.shapes
    .map((s) => `<path d="${s.d}" fill="${s.fill}"/>`)
    .join("")}</svg>`;
}

const LETTERS: Record<LayerKey, string> = { interface: "i", api: "a", data: "d", services: "s" };

/** Address of the tile image for a project. */
export function tileUrl(seed: string, layers: LayerKey[]) {
  return `/tiles/${seed}.${layers.map((l) => LETTERS[l]).join("") || "i"}.svg`;
}

export function layersFromLetters(letters: string): LayerKey[] {
  return (Object.keys(LETTERS) as LayerKey[]).filter((l) => letters.includes(LETTERS[l]));
}
