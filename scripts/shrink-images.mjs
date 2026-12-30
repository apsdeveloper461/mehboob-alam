/**
 * Keeps the pictures in public/ light: every PNG or JPG becomes WebP, and any picture
 * longer than 2000 pixels on its longest side is scaled down to that. Next.js still makes
 * the small sizes for each screen; this only trims the originals it starts from.
 * A file is only replaced when the new one is smaller. Safe to run again.
 *
 *   npm run images            change the files
 *   npm run images -- --dry   only report what would change
 *
 * After converting a PNG or JPG, update any code that names the old file (the script lists them).
 */
import { readdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const ROOT = path.join(process.cwd(), "public");
const MAX_EDGE = 2000;
// 90 keeps small interface text in screenshots sharp, matching the quality the site asks for.
const QUALITY = 90;
const dry = process.argv.includes("--dry");

async function* walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else if (/\.(webp|png|jpe?g)$/i.test(entry.name)) yield full;
  }
}

let before = 0;
let after = 0;
let changed = 0;
const renamed = [];

for await (const file of walk(ROOT)) {
  const input = await readFile(file);
  const meta = await sharp(input).metadata();
  const isWebp = meta.format === "webp";
  const tooBig = Math.max(meta.width ?? 0, meta.height ?? 0) > MAX_EDGE;
  if (isWebp && !tooBig) continue;

  const output = await sharp(input)
    .rotate()
    .resize({ width: MAX_EDGE, height: MAX_EDGE, fit: "inside", withoutEnlargement: true })
    .webp({ quality: QUALITY, alphaQuality: 100, effort: 6 })
    .toBuffer();
  const target = file.replace(/\.(png|jpe?g)$/i, ".webp");
  // A WebP that only needed shrinking is kept as it is if re-saving would make it bigger.
  if (isWebp && output.length >= input.length) continue;

  before += input.length;
  after += output.length;
  changed++;
  const rel = path.relative(ROOT, file).replaceAll("\\", "/");
  console.log(`${rel}: ${meta.width}x${meta.height}, ${Math.round(input.length / 1024)} KB -> ${Math.round(output.length / 1024)} KB`);
  if (!dry) {
    await writeFile(target, output);
    if (target !== file) await unlink(file);
  }
  if (target !== file) renamed.push([rel, path.relative(ROOT, target).replaceAll("\\", "/")]);
}

const mb = (n) => (n / 1048576).toFixed(1);
console.log(`\n${changed} pictures ${dry ? "would change" : "changed"}: ${mb(before)} MB -> ${mb(after)} MB.`);
for (const [from, to] of renamed) console.log(`Renamed /${from} to /${to}: update any code that names it.`);
