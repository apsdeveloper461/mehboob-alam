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

/** Brighter versions of the layer colours, for the light that falls on the top of each sheet. */
const LIT: Record<LayerKey, string> = { interface: "#5b7cff", api: "#2cc4bd", data: "#ffcf5c", services: "#f0647f" };

/** A project's layers as a stack of sheets. Stands in as the cover until it has a picture. */
export function tileSvg(seed: string, layers: LayerKey[], width = 1280, height = 800) {
  const next = random(seed);
  const used = layers.length ? layers : (["interface"] as LayerKey[]);
  const glow = [used[Math.floor(next() * used.length)], used[used.length - 1]];
  const cx = 640 + (next() - 0.5) * 120;
  const w = 330 + next() * 40;
  const h = w * (0.4 + next() * 0.08);
  const gap = 96 + next() * 26;
  const thick = 24;
  const top = 400 - ((used.length - 1) * gap) / 2 - 10;
  const sheets = [...used].reverse().map((layer, i) => {
    const y = top + (used.length - 1 - i) * gap;
    const [base, deep] = LAYER_HEX[layer];
    const p = (x: number, dy: number) => `${f(cx + x)} ${f(y + dy)}`;
    return `<path d="M${p(-w, 0)}L${p(0, h)}L${p(0, h + thick)}L${p(-w, thick)}Z" fill="${deep}"/>
      <path d="M${p(w, 0)}L${p(0, h)}L${p(0, h + thick)}L${p(w, thick)}Z" fill="${deep}" opacity=".82"/>
      <path d="M${p(-w, 0)}L${p(0, -h)}L${p(w, 0)}L${p(0, h)}Z" fill="url(#${layer})"/>
      <g transform="translate(${f(cx)} ${f(y)}) scale(1 ${f(h / w)}) rotate(45)"><path d="${star(0, 0, w * 0.36)}" fill="${base}" opacity=".55"/><path d="${star(0, 0, w * 0.2)}" fill="#fff" opacity=".2"/></g>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 800" width="${width}" height="${height}" preserveAspectRatio="xMidYMid slice"><defs>${used
    .map((l) => `<linearGradient id="${l}" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${LIT[l]}"/><stop offset="1" stop-color="${LAYER_HEX[l][0]}"/></linearGradient>`)
    .join("")}${glow
    .map((l, i) => `<radialGradient id="g${i}"><stop stop-color="${LAYER_HEX[l][0]}" stop-opacity=".75"/><stop offset="1" stop-color="${LAYER_HEX[l][0]}" stop-opacity="0"/></radialGradient>`)
    .join("")}</defs><rect width="1280" height="800" fill="#111c55"/><ellipse cx="180" cy="60" rx="760" ry="560" fill="url(#g0)"/><ellipse cx="1180" cy="800" rx="720" ry="560" fill="url(#g1)"/>${sheets.join("")}</svg>`;
}

const LETTERS: Record<LayerKey, string> = { interface: "i", api: "a", data: "d", services: "s" };

/** Address of the tile image for a project. */
export function tileUrl(seed: string, layers: LayerKey[]) {
  return `/art/${seed}.${layers.map((l) => LETTERS[l]).join("") || "i"}.svg`;
}

export function layersFromLetters(letters: string): LayerKey[] {
  return (Object.keys(LETTERS) as LayerKey[]).filter((l) => letters.includes(LETTERS[l]));
}
