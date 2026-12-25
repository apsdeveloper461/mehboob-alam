/**
 * Builds public/covers/<slug>.webp from the screenshots in public/shots.
 * Run `npm run covers` for all of them, or `npm run covers -- myo-tees vln` for some.
 */
import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import sharp from "sharp";
import { star } from "../../lib/tiles.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const W = 1600;
const H = 1000;

/**
 * floor:  screens laid out like tiles on a floor, seen at an angle
 * window: one large screen with a phone in front
 * card:   a smaller screen centred on tilework, for apps that open on a login
 * stairs: screens stepping down from left to right
 */
const covers = {
  "myo-tees": ["floor", "#2c2a72", "#5fd1c0", ["editor", "home", "ai-chat", "credits", "dashboard", "home"]],
  "mama-and-mini": ["window", "#d83a5e", "#f9c04d", ["home"], "mobile"],
  snap2sketch: ["stairs", "#7c5cc4", "#f7c948", ["login", "styles", "home"]],
  "chalkscript-ai": ["window", "#c8f04a", "#1a1b17", ["home"], "mobile"],
  lingualatvia: ["floor", "#17497f", "#f5e04a", ["home", "matching", "chatbot", "fill-in-the-blanks", "home", "matching"]],
  vln: ["window", "#04955f", "#bdf0d8", ["home"], "mobile"],
  feastpop: ["floor", "#57002f", "#ff7a45", ["explore", "home", "partners", "messages", "connections", "home"]],
  "caption-crafter": ["stairs", "#6f5ce7", "#b9f3ee", ["dashboard", "generate", "home"]],
  "hid-content-app": ["window", "#f36a10", "#e52b8a", ["login"], "mobile"],
  "xavinex-devlog": ["card", "#0ea2dc", "#0b4a6b", ["login"], 1.55],
  azro: ["stairs", "#b3129f", "#f3a6e6", ["community", "categories", "home"]],
  "engro-tbt": ["card", "#5b9a07", "#f4b223", ["login"], 1.4],
  "email-verifier": ["stairs", "#4658c9", "#8ff0c2", ["home", "pricing"]],
  "tm-intergratix": ["floor", "#0b1f24", "#1fa85a", ["home", "projects", "assessments", "sign-up", "projects", "home"]],
  "khata-circle": ["window", "#1c4a37", "#e8dcb8", ["home"], "mobile"],
  prodexa: ["window", "#23252b", "#9aa3b5", ["home"], "mobile"],
  philometric: ["window", "#e2500f", "#f8c9b0", ["home"], "mobile"],
  parkclear: ["window", "#00a3b4", "#ff6a00", ["home"], "mobile"],
  "zoom-clone": ["card", "#0e78f9", "#ff742e", ["home"]],
  apscodenotes: ["stairs", "#8a1c8f", "#f0b7ea", ["home", "library"]],
  "designer-landing": ["card", "#17a596", "#d8d0ff", ["home"]],
  "uet-routes": ["card", "#1d5fd1", "#8fd3ff", ["login"]],
  noxvote: ["card", "#1b2f66", "#3f82f6", ["about"]],
  "fyp-flow": ["window", "#2563eb", "#bcd4ff", ["home"], "mobile"],
  "student-database": ["floor", "#1f6fc0", "#6fe0ff", ["home", "courses", "grades", "login", "current-course", "fee"]],
  "lms-cpp": ["stairs", "#3a2f7d", "#f4b223", ["screen-1", "screen-3", "screen-5"]],
  "car-rental": ["stairs", "#c9860a", "#1b1b1b", ["screen-1", "screen-3"]],
  "medical-store": ["card", "#1b6b74", "#f0b23a", ["products"]],
  "adorners-events": ["card", "#3b82f6", "#f4b223", ["login"], 1.6],
  "belto-doc": ["card", "#d9a514", "#1c1c22", ["home"]],
};

const shot = (slug, name) =>
  `data:image/webp;base64,${readFileSync(path.join(root, "public/shots", slug, `${name}.webp`)).toString("base64")}`;

const ratios = new Map();
const ratio = (slug, name) => ratios.get(`${slug}/${name}`);

/** Quiet star-and-cross ground in two mixes of the project's own colours. */
function ground(base, accent, size) {
  const stars = [];
  for (let y = 0; y <= H + size; y += size) {
    for (let x = 0; x <= W + size; x += size) {
      stars.push(star(x, y, size / 2));
    }
  }
  const cores = [];
  for (let y = 0; y <= H + size; y += size) for (let x = 0; x <= W + size; x += size) cores.push(star(x, y, size * 0.27, 0.5));
  return `<svg class="ground" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice">
    <path d="${stars.join("")}" fill="color-mix(in oklab, ${base} 86%, ${accent})"/>
    <path d="${cores.join("")}" fill="color-mix(in oklab, ${base} 66%, ${accent})"/></svg>`;
}

const css = `*{margin:0;box-sizing:border-box}body{width:${W}px;height:${H}px;overflow:hidden;position:relative;background:var(--base)}
.ground{position:absolute;inset:0;width:100%;height:100%}
.scene{position:absolute;inset:0;perspective:2600px}
.sheet{position:absolute;transform-style:preserve-3d}
.sheet .face{position:absolute;inset:0;background-size:cover;background-position:top center;background-color:#fff}
.sheet::before,.sheet::after{content:"";position:absolute;background:color-mix(in oklab,var(--accent) 78%,#0a1030)}
.sheet::before{left:0;right:0;bottom:0;height:var(--t);transform-origin:50% 100%;transform:rotateX(-90deg)}
.sheet::after{top:0;bottom:0;left:0;width:var(--t);transform-origin:0 50%;transform:rotateY(90deg);filter:brightness(.78)}
.flat{position:absolute;background-size:cover;background-position:top center;background-color:#fff}
.under{position:absolute}
.phone{position:absolute;border-radius:44px;background-size:cover;background-position:top center;border:12px solid #0d1330;box-shadow:0 40px 80px rgb(5 10 40/.38)}`;

function floor(slug, images) {
  const w = 760;
  const h = 475;
  const gap = 44;
  const sheets = images
    .map((name, i) => {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const lift = [70, 0, 34, 0, 60, 0][i];
      return `<div class="sheet" style="--t:22px;width:${w}px;height:${h}px;left:${col * (w + gap) - (row ? 380 : 0)}px;top:${row * (h + gap)}px;transform:translateZ(${lift}px)">
        <div style="position:absolute;inset:0;transform:translateZ(${-lift - 21}px) translate(26px,30px);background:rgb(4 8 40/.42);filter:blur(22px)"></div>
        <div class="face" style="background-image:url(${shot(slug, name)})"></div></div>`;
    })
    .join("");
  return `<div class="scene"><div style="position:absolute;left:-210px;top:-40px;width:2360px;height:994px;transform-style:preserve-3d;transform:rotateX(50deg) rotateZ(-28deg) scale(1.02)">${sheets}</div></div>`;
}

function windowed(slug, [name], phone) {
  const box = "width:1360px;height:900px";
  return `<div class="under" style="left:132px;top:172px;${box};background:var(--accent)"></div>
    <div class="under" style="left:114px;top:154px;${box};background:color-mix(in oklab,var(--accent) 45%,#0a1030)"></div>
    <div class="flat" style="left:96px;top:136px;${box};background-size:100% auto;background-repeat:no-repeat;background-image:url(${shot(slug, name)})"></div>
    <div class="phone" style="right:64px;bottom:-90px;width:340px;height:722px;background-image:url(${shot(slug, phone)})"></div>`;
}

/** `zoom` closes in on a small login form that would otherwise be lost in white space. */
function card(slug, [name], zoom = 1) {
  const w = 1160;
  const h = Math.min(740, w / ratio(slug, name));
  const box = `width:${w}px;height:${h}px`;
  const x = (W - w) / 2 - 18;
  const y = (H - h) / 2 - 18;
  return `<div class="under" style="left:${x + 36}px;top:${y + 36}px;${box};background:var(--accent)"></div>
    <div class="under" style="left:${x + 18}px;top:${y + 18}px;${box};background:color-mix(in oklab,var(--accent) 45%,#0a1030)"></div>
    <div class="flat" style="left:${x}px;top:${y}px;${box};background-size:${100 * zoom}% auto;background-position:center;background-image:url(${shot(slug, name)})"></div>`;
}

function stairs(slug, images) {
  const n = images.length;
  const w = n === 3 ? 900 : 1040;
  const heights = images.map((name) => Math.min(w * 0.625, w / ratio(slug, name)));
  const dx = n === 3 ? 300 : 360;
  const dy = n === 3 ? 160 : 220;
  const left = (W - (w + dx * (n - 1))) / 2;
  const top = (H - (heights.at(-1) + dy * (n - 1))) / 2;
  return images
    .map((name, i) => {
      const box = `width:${w}px;height:${heights[i]}px`;
      return `<div class="under" style="left:${left + dx * i + 16}px;top:${top + dy * i + 16}px;${box};background:var(--accent)"></div>
      <div class="flat" style="left:${left + dx * i}px;top:${top + dy * i}px;${box};box-shadow:0 18px 50px rgb(5 10 40/.28);background-image:url(${shot(slug, name)})"></div>`;
    })
    .join("");
}

const layouts = { floor, window: windowed, card, stairs };
const wanted = process.argv.slice(2);
const queue = Object.entries(covers).filter(([slug]) => !wanted.length || wanted.includes(slug));
mkdirSync(path.join(root, "public/covers"), { recursive: true });

const browser = await chromium.launch({ channel: "chrome", headless: true });
await Promise.all(
  Array.from({ length: 6 }, async () => {
    const page = await browser.newPage({ viewport: { width: W, height: H } });
    for (let job = queue.shift(); job; job = queue.shift()) {
      const [slug, [layout, base, accent, images, extra]] = job;
      for (const name of images) {
        const m = await sharp(path.join(root, "public/shots", slug, `${name}.webp`)).metadata();
        ratios.set(`${slug}/${name}`, m.width / m.height);
      }
      const size = layout === "card" ? 200 : 160;
      await page.setContent(
        `<style>:root{--base:${base};--accent:${accent}}${css}</style>${ground(base, accent, size)}${layouts[layout](slug, images, extra)}`,
        { waitUntil: "load" },
      );
      await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode())));
      const png = await page.screenshot();
      const out = await sharp(png).webp({ quality: 84 }).toFile(path.join(root, "public/covers", `${slug}.webp`));
      console.log(`${slug} ${Math.round(out.size / 1024)} KB`);
    }
    await page.close();
  }),
);
await browser.close();
