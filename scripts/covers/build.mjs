/**
 * Builds public/projects/<slug>/cover.webp: a studio-style picture of each project, made
 * from its screens in the same folder or its code in scripts/covers/code.
 * Run `npm run covers` for all of them, or `npm run covers -- mama-and-mini khata-circle` for some.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import sharp from "sharp";
import { codeToHtml } from "shiki";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
const W = 1600;
const H = 1000;
/** Pixels per CSS pixel. Covers come out at 2400 x 1500. */
const SCALE = 1.5;

/**
 * studio: a browser window at an angle with a phone in front. `side` picks which way it turns
 * front:  a window facing you, running off the bottom edge, with an optional second one behind
 * duo:    two windows, one stepping in front of the other
 * phones: two or three phones
 * pages:  tall page captures side by side
 * plots:  charts on cards
 * code:   an editor showing real code from the project
 * term:   a terminal
 *
 * Colours: base, light at the top left, light at the bottom right.
 */
const covers = {
  "mama-and-mini": ["studio", ["#c2185b", "#ff9db8", "#3a0b2b"], { shot: "storefront", phone: "mobile-home", url: "Mama & Mini", out: "cover-raspberry" }],
  "chalkscript-ai": ["studio", ["#8fb51f", "#e3ff7a", "#2f5a1d"], { shot: "home", phone: "mobile", url: "chalkscriptai.vercel.app", side: -1, dark: true }],
  "khata-circle": ["phones", ["#1c4a37", "#5f9a78", "#0b2a24"], { phones: ["mobile-person", "mobile", "mobile-cash"] }],
  lingualatvia: ["duo", ["#1d5795", "#58b0e8", "#0f2c63"], { shots: ["chatbot", "home"], url: "lingua-latvia.vercel.app" }],
  feastpop: ["studio", ["#8a1140", "#ff7d4d", "#3f0127"], { shot: "explore", phone: "mobile", url: "feastpop-taupe.vercel.app" }],
  "caption-crafter": ["studio", ["#6d55e0", "#8fe0ee", "#3b2aa6"], { shot: "home", phone: "mobile", url: "captions-crafter.vercel.app", side: -1 }],
  prodexa: ["studio", ["#4b5163", "#aab4ca", "#1c1f29"], { shot: "home", phone: "mobile", url: "pro-dexa.vercel.app" }],
  "fyp-flow": ["studio", ["#2359db", "#7fb4ff", "#152f8f"], { shot: "home", phone: "mobile", url: "fyp-flow.vercel.app", side: -1 }],
  rasulsa: ["studio", ["#3b3f46", "#b9bec7", "#0d0f13"], { shot: "basics", phone: "mobile-home", url: "rasulsa.vercel.app", side: -1, dark: true }],
  azro: ["studio", ["#a3178f", "#f58ad0", "#4d0a6b"], { shot: "home", phone: "mobile", url: "azro.vercel.app" }],
  "email-verifier": ["duo", ["#4457c4", "#74dcbf", "#26307f"], { shots: ["pricing", "home"], url: "email-verifier-xavinex.vercel.app" }],
  "tm-intergratix": ["pages", ["#0f3b2b", "#2f9e63", "#071d1f"], { shots: ["home", "projects", "assessments", "sign-up"] }],
  philometric: ["studio", ["#d6551c", "#ffc08f", "#7d2410"], { shot: "home", phone: "mobile", url: "philometric.com", side: -1 }],
  "zirah-studio": ["studio", ["#b07a72", "#f3d2c4", "#59353a"], { shot: "home", phone: "mobile", url: "Zirah Studio" }],
  savr: ["studio", ["#5b6472", "#d5dce6", "#262b35"], { shot: "home", phone: "mobile", url: "Savr", side: -1 }],
  "spend-savvy": ["front", ["#138a4b", "#8ce6ae", "#07462f"], { shot: "dashboard", url: "SpendSavvy" }],
  parkclear: ["studio", ["#0a8ea0", "#7fe0df", "#0a4662"], { shot: "home", phone: "mobile", url: "park-clear.vercel.app" }],
  "zoom-clone": ["front", ["#1f6fe0", "#79b8ff", "#14307c"], { shot: "home", url: "Meetings", dark: true }],
  apscodenotes: ["studio", ["#82288c", "#e59be0", "#3e1260"], { shot: "home", phone: "mobile", url: "apscodesnotes.vercel.app", side: -1 }],
  "designer-landing": ["front", ["#1f9d8d", "#a9ece0", "#4b4aa0"], { shot: "home", url: "Landing page" }],
  "cosmic-cursor-glow": ["front", ["#5a2bd0", "#a97dff", "#0b4b5e"], { shot: "projects", url: "Portfolio concept", dark: true }],
  "uet-routes": ["studio", ["#2064c8", "#86c5ff", "#123075"], { shot: "login", phone: "mobile", url: "uet-rms-final.vercel.app" }],
  noxvote: ["front", ["#22408f", "#5f92ff", "#0c1840"], { shot: "about", url: "NoxVote", dark: true }],
  "student-database": ["duo", ["#1676c4", "#78d5ff", "#0d3f86"], { shots: ["grades", "courses"], url: "Student panel" }],
  "medical-store": ["front", ["#1d6f78", "#8ad4cf", "#0d3a48"], { shot: "products", url: "medical-store-mern-app.vercel.app", dark: true }],
  "adorners-events": ["front", ["#3b74de", "#a4c8ff", "#1f3b92"], { shot: "login", url: "adorner.vercel.app", zoom: 2 }],
  "belto-doc": ["studio", ["#b98a12", "#ffe08a", "#5a3d0c"], { shot: "home", phone: "mobile", url: "belto-doc.vercel.app" }],
  "smart-card-auth": ["front", ["#2b57c9", "#8fb2ff", "#172a75"], { shot: "login", url: "Smart card sign-in", zoom: 1.9 }],
  "agentic-ocr": ["front", ["#4a45b8", "#8f97ff", "#191a4d"], { shot: "home", url: "Agentic OCR", dark: true }],
  "password-generator": ["front", ["#0f7fb0", "#7fe3ea", "#1c3f9b"], { shot: "home", url: "Password generator", zoom: 2, y: 0 }],
  "background-changer": ["front", ["#8a2ea6", "#f59ad6", "#3e1a7d"], { shot: "home", url: "Background changer" }],
  "text-manipulator": ["front", ["#3866a8", "#a6cdf5", "#1b2f63"], { shot: "home", url: "Text manipulator" }],
  "todo-codealpha": ["front", ["#8d2450", "#f08aa0", "#2f1b66"], { shot: "home", url: "To-do list", dark: true }],
  "js-projects": ["duo", ["#b32c7a", "#ff9f8a", "#3c1a80"], { shots: ["todo", "tic-tac-toe"], url: "Browser games" }],
  "html-practice": ["duo", ["#c4552a", "#ffc38a", "#7a2240"], { shots: ["colours", "home"], url: "Practice pages" }],
  "earlier-portfolios": ["front", ["#5a35c4", "#a98bff", "#1c1147"], { shot: "version-2025", url: "mehboob-sable.vercel.app", dark: true }],
  "ai-labs": ["plots", ["#2b6fa8", "#8fd0f0", "#1a3270"], { plots: ["k-vs-accuracy", "search-graph", "knn-accuracy"] }],
  "machine-learning": ["plots", ["#0f7d74", "#8fe6cf", "#123f63"], { plots: ["clusters", "svc-accuracy", "first-digits"] }],
  flowledger: ["code", ["#b3304c", "#ff9c94", "#571a45"], { file: "main.ts" }],
  worksphere: ["code", ["#6a3fb5", "#c3a0ff", "#2c1b6b"], { file: "Service1.svc.cs" }],
  "pharmacy-pos": ["code", ["#0f8571", "#8ce8c8", "#0d4257"], { file: "OrderService.cs" }],
  "ecommerce-ead": ["code", ["#4a55c2", "#9fb4ff", "#23246b"], { file: "OrderRepository.cs" }],
  "mpi-matrix": ["code", ["#2a6ba6", "#ffd971", "#17366e"], { file: "mpi_matrix_multiply.py" }],
  "ums-php": ["code", ["#5560b5", "#b3bcff", "#272a66"], { file: "Auth.php" }],
  "ai-tic-tac-toe": ["code", ["#a33a3a", "#ffa27c", "#3f1730"], { file: "AIEngine.asm" }],
  "roll-a-ball": ["code", ["#3f7f3a", "#c4e87c", "#164a43"], { file: "PlayerController.cs" }],
  "gen-ai": ["code", ["#a8671b", "#ffd88a", "#5b2438"], { file: "text_classification.py" }],
  "information-security-labs": ["code", ["#2f4f78", "#8bb7e0", "#121f3f"], { file: "vigenere_cipher.py" }],
  "computer-network-labs": ["code", ["#1b7a94", "#8be2ea", "#123a5e"], { file: "server.py" }],
  "dsa-cpp": ["code", ["#2f5fc4", "#8fc0ff", "#1a2a72"], { file: "avl_tree.cpp" }],
  "microsoft-teams-clone": ["code", ["#5055b8", "#b0b2ff", "#262763"], { file: "Chats.jsx" }],
  "contact-api": ["code", ["#3c7d3f", "#b5e08a", "#174236"], { file: "controllerContact.js" }],
  "php-ecommerce": ["code", ["#6a58a8", "#cbb6f5", "#2f2560"], { file: "CRUD.php" }],
  "cpp-oop-classes": ["code", ["#23699e", "#92d2f2", "#142f62"], { file: "Rational.h" }],
  "lms-cpp": ["term", ["#5a45a8", "#b9a4ff", "#231a55"], { file: "Learning Management System" }],
  "car-rental": ["term", ["#a8741a", "#ffd27a", "#4f2a17"], { file: "Car rental system" }],
};

const file = (slug, name) => path.join(root, "public/projects", slug, `${name}.webp`);
const shot = (slug, name) => `data:image/webp;base64,${readFileSync(file(slug, name)).toString("base64")}`;

/** Soft studio light in the project's colours. */
function ground([base, light, deep], side = 1) {
  return `<div class="ground" style="background:
      radial-gradient(1000px 760px at ${side > 0 ? 8 : 92}% -4% in oklab, ${light}, transparent 72%),
      radial-gradient(1200px 900px at ${side > 0 ? 100 : 0}% 108% in oklab, ${deep}, transparent 74%),
      linear-gradient(${side > 0 ? 130 : 230}deg in oklab, ${base}, color-mix(in oklab, ${base} 70%, ${deep}))"></div>
    <svg class="ground grain"><filter id="g"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter><rect width="100%" height="100%" filter="url(#g)"/></svg>`;
}

const css = `*{margin:0;box-sizing:border-box}body{width:${W}px;height:${H}px;overflow:hidden;position:relative;font-family:"Segoe UI",system-ui,sans-serif;-webkit-font-smoothing:antialiased}
.ground{position:absolute;inset:0;width:100%;height:100%}.grain{opacity:.16;mix-blend-mode:soft-light}
.scene{position:absolute;inset:0;perspective:2800px}
.win{position:absolute;border-radius:18px;overflow:hidden;background:#fff;box-shadow:0 0 0 1px rgb(255 255 255/.22),0 3px 6px rgb(6 10 36/.2),0 24px 48px rgb(6 10 36/.26),0 70px 130px rgb(6 10 36/.42)}
.bar{height:46px;display:flex;align-items:center;gap:9px;padding:0 18px;background:#f4f5f8;border-bottom:1px solid #e3e6ee;color:#5a6277;font-size:15px}
.bar i{width:13px;height:13px;border-radius:50%;background:#ff5f57}.bar i:nth-child(2){background:#febc2e}.bar i:nth-child(3){background:#28c840}
.url{flex:1;margin:0 74px 0 18px;height:28px;border-radius:8px;background:#fff;box-shadow:inset 0 0 0 1px #e3e6ee;display:flex;align-items:center;justify-content:center}
.dark .bar{background:#1b1e2a;border-color:#2b3040;color:#a9b1c6}.dark .url{background:#262a39;box-shadow:none}
.view{background-size:cover;background-position:top left;background-repeat:no-repeat}
.phone{position:absolute;border-radius:56px;padding:11px;background:linear-gradient(135deg,#4a4f5e,#0c0e15 28%,#0c0e15 70%,#3a3f4d);box-shadow:0 0 0 1.5px rgb(255 255 255/.28),0 30px 60px rgb(6 10 36/.4),0 80px 130px rgb(6 10 36/.5)}
.phone>div{width:100%;height:100%;border-radius:46px;background-size:cover;background-position:top center;background-color:#fff}
.edit{background:#0d1228;color:#d6deff}.edit .bar{background:#0a0e20;border-color:#1c2342;color:#aab6df;height:54px}
.tab{align-self:end;margin-left:18px;padding:0 24px;height:42px;display:flex;align-items:center;background:#0d1228;border-radius:10px 10px 0 0;color:#e8edff;font-size:17px}
pre{font:500 21.5px/1.62 "Cascadia Code","Cascadia Mono",Consolas,monospace;padding:28px 34px 0 0;background:none!important;tab-size:4}
.code .line{counter-increment:l}.code .line::before{content:counter(l);display:inline-block;width:76px;margin-right:26px;text-align:right;color:#46517f}
.card{position:absolute;border-radius:20px;background:#fff;padding:26px;box-shadow:0 3px 6px rgb(6 10 36/.18),0 26px 54px rgb(6 10 36/.3),0 70px 120px rgb(6 10 36/.36)}
.card div{width:100%;height:100%;background-size:contain;background-position:center;background-repeat:no-repeat}`;

const dots = "<i></i><i></i><i></i>";

/** Width over height of every screen used by the cover being built. */
const ratios = new Map();

/** A browser window. `zoom` closes in on a small form that would otherwise be lost in white space. */
function browser(slug, name, { w, h, style = "", url = "", dark, zoom = 1, y = 50 }) {
  const at = zoom > 1 ? `background-size:${zoom * 100}% auto;background-position:50% ${y}%;` : "";
  return `<div class="win${dark ? " dark" : ""}" style="width:${w}px;height:${h + 46}px;${style}"><div class="bar">${dots}<span class="url">${url}</span></div>
    <div class="view" style="height:${h}px;${at}background-image:url(${shot(slug, name)})"></div></div>`;
}
const phone = (slug, name, w, style) =>
  `<div class="phone" style="width:${w}px;height:${Math.round((w - 22) * (844 / 390) + 22)}px;${style}"><div style="background-image:url(${shot(slug, name)})"></div></div>`;

const layouts = {
  studio(slug, { shot: name, phone: small, side = 1, url, dark }) {
    // Turned the other way, the window leans back on the right, so it needs a little more room there.
    return `<div class="scene">
      ${browser(slug, name, { w: 1250, h: 781, url, dark, style: `left:${side > 0 ? 92 : 78}px;top:${side > 0 ? 100 : 84}px;transform:rotateX(9deg) rotateY(${side * 14}deg) rotateZ(${side * -2.2}deg)` })}
      ${phone(slug, small, 322, `right:${side > 0 ? 100 : 84}px;top:${side > 0 ? 248 : 236}px;transform:translateZ(150px) rotateX(6deg) rotateY(${side * -12}deg) rotateZ(${side * 2}deg)`)}
    </div>`;
  },
  front(slug, { shot: name, url, dark, zoom, y }) {
    // A wide screenshot is shown whole, floating. Anything taller runs off the bottom edge.
    const wide = !zoom && ratios.get(`${slug}/${name}`) > 1.65;
    const h = wide ? Math.round(1304 / ratios.get(`${slug}/${name}`)) : 850;
    const top = wide ? Math.round((H - h - 46) / 2) + 18 : 134;
    return `<div class="win" style="left:236px;top:${top - 56}px;width:1128px;height:300px;opacity:.28"></div>
     <div class="win" style="left:192px;top:${top - 30}px;width:1216px;height:300px;opacity:.5"></div>
     ${browser(slug, name, { w: 1304, h, url, dark, zoom, y, style: `left:148px;top:${top}px` })}`;
  },
  duo: (slug, { shots: [back, front], url }) =>
    `<div class="scene">
      ${browser(slug, back, { w: 1010, h: 580, url, style: "left:92px;top:78px;transform:rotateX(8deg) rotateY(13deg) rotateZ(-2deg)" })}
      ${browser(slug, front, { w: 1070, h: 600, url, style: "left:440px;top:304px;transform:translateZ(90px) rotateX(8deg) rotateY(13deg) rotateZ(-2deg)" })}
    </div>`,
  phones: (slug, { phones }) =>
    `<div class="scene">${phones
      .map((name, i) => {
        const o = i - (phones.length - 1) / 2;
        return phone(slug, name, 388, `left:${606 + o * 452}px;top:${o ? 150 : 72}px;transform:translateZ(${o ? 0 : 90}px) rotateY(${o * -17}deg) rotateZ(${o * 2.5}deg)`);
      })
      .join("")}</div>`,
  pages: (slug, { shots }) =>
    `<div style="position:absolute;inset:0;transform:rotate(-4deg) scale(1.06)">${shots
      .map((name, i) => {
        const [left, top, w] = [[70, 40, 400], [510, 170, 480], [1030, -20, 540], [1030, 612, 540]][i];
        return `<div class="win" style="left:${left}px;top:${top}px;width:${w}px;height:${Math.round(w / ratios.get(`${slug}/${name}`))}px"><div class="view" style="height:100%;background-image:url(${shot(slug, name)})"></div></div>`;
      })
      .join("")}</div>`,
  plots: (slug, { plots: [a, b, c] }) =>
    `<div class="scene">
      <div class="card" style="left:96px;top:92px;width:760px;height:800px;transform:rotateY(9deg) rotateZ(-2deg)"><div style="background-image:url(${shot(slug, a)})"></div></div>
      <div class="card" style="left:850px;top:70px;width:640px;height:450px;transform:translateZ(60px) rotateY(9deg) rotateZ(-2deg)"><div style="background-image:url(${shot(slug, b)})"></div></div>
      <div class="card" style="left:810px;top:552px;width:650px;height:360px;transform:translateZ(90px) rotateY(9deg) rotateZ(-2deg)"><div style="background-image:url(${shot(slug, c)})"></div></div>
    </div>`,
  async code(slug, { file: name }) {
    const dir = path.join(here, "code");
    const source = readdirSync(dir).find((f) => f.startsWith(`${slug}.`));
    const lang = { cs: "csharp", h: "cpp" }[path.extname(source).slice(1)] ?? path.extname(source).slice(1);
    const lines = readFileSync(path.join(dir, source), "utf8").replace(/\r/g, "").replace(/^\uFEFF/, "").replace(/^\s*\n/, "").trimEnd().split("\n");
    const pad = Math.min(...lines.filter((l) => l.trim()).map((l) => l.match(/^\s*/)[0].length));
    const html = await codeToHtml(lines.map((l) => l.slice(pad)).join("\n"), { lang, theme: "night-owl" });
    return `<div class="win edit code" style="left:150px;top:112px;width:1300px;height:930px"><div class="bar">${dots}<span class="tab">${name}</span></div>${html}</div>`;
  },
  term(slug, { file: name }) {
    const text = readFileSync(path.join(here, "code", `${slug}.txt`), "utf8").replace(/&/g, "&amp;").replace(/</g, "&lt;");
    return `<div class="win edit" style="left:150px;top:112px;width:1300px;height:930px"><div class="bar">${dots}<span class="tab">${name}</span></div><pre style="padding-left:52px;font-size:23px;line-height:1.72">${text}</pre></div>`;
  },
};

const wanted = process.argv.slice(2);
const queue = Object.entries(covers).filter(([slug]) => !wanted.length || wanted.includes(slug));

const chrome = await chromium.launch({ channel: "chrome", headless: true });
let done = 0;
await Promise.all(
  Array.from({ length: 5 }, async () => {
    const page = await chrome.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: SCALE });
    for (let job = queue.shift(); job; job = queue.shift()) {
      const [slug, [layout, colours, options]] = job;
      const names = [options.shot, options.phone, ...(options.shots ?? []), ...(options.phones ?? []), ...(options.plots ?? [])].filter(Boolean);
      const missing = names.filter((n) => !existsSync(file(slug, n)));
      if (missing.length) {
        console.log(`${slug}: no screen called ${missing.join(", ")}`);
        continue;
      }
      for (const n of names) {
        const m = await sharp(file(slug, n)).metadata();
        ratios.set(`${slug}/${n}`, m.width / m.height);
      }
      await page.setContent(`<!doctype html><style>${css}</style>${ground(colours, options.side)}${await layouts[layout](slug, options)}`, { waitUntil: "load" });
      await page.evaluate(() => document.fonts.ready);
      const folder = path.join(root, "public/projects", slug);
      mkdirSync(folder, { recursive: true });
      const png = await page.screenshot({ type: "png" });
      await sharp(png).webp({ quality: 88, smartSubsample: true }).toFile(path.join(folder, `${options.out ?? "cover"}.webp`));
      done++;
    }
  }),
);
await chrome.close();
console.log(`${done} covers written to public/projects`);
