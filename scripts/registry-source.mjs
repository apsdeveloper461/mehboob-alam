// Writes registry.json: the kit as a shadcn registry, served at /registry.
// Run with `npm run registry` (it also builds the JSON files into public/registry).
import { writeFileSync } from "node:fs";

// REGISTRY_SITE lets a test build point at a local server instead.
const site = process.env.REGISTRY_SITE ?? "https://mehboobalam.vercel.app";
const own = (name) => `${site}/registry/${name}.json`;

const brand = {
  light: { glaze: "#eef3f8", paper: "#ffffff", ink: "#12205a", "ink-soft": "#4a5a8c", line: "#c8d4e6", cobalt: "#2347c9", invert: "#ffffff" },
  dark: { glaze: "#0a1033", paper: "#121a47", ink: "#eef2ff", "ink-soft": "#aab6e0", line: "#2b376f", cobalt: "#7d97ff", invert: "#0a1033" },
};
// shadcn's colour names, each pointing at a brand colour, so every component takes the look.
const roles = {
  background: "var(--glaze)",
  foreground: "var(--ink)",
  card: "var(--paper)",
  "card-foreground": "var(--ink)",
  popover: "var(--paper)",
  "popover-foreground": "var(--ink)",
  primary: "var(--ink)",
  "primary-foreground": "var(--invert)",
  secondary: "color-mix(in oklab, var(--line) 45%, var(--paper))",
  "secondary-foreground": "var(--ink)",
  muted: "color-mix(in oklab, var(--line) 35%, var(--paper))",
  "muted-foreground": "var(--ink-soft)",
  accent: "color-mix(in oklab, var(--cobalt) 12%, var(--paper))",
  "accent-foreground": "var(--ink)",
  destructive: "#d23c5b",
  border: "var(--line)",
  input: "var(--line)",
  ring: "#f4b223",
  sidebar: "#0d1a57",
  "sidebar-foreground": "#ffffff",
  "sidebar-primary": "#f4b223",
  "sidebar-primary-foreground": "#0d1a57",
  "sidebar-accent": "rgb(255 255 255 / 0.12)",
  "sidebar-accent-foreground": "#ffffff",
  "sidebar-border": "rgb(255 255 255 / 0.16)",
  "sidebar-ring": "#f4b223",
};
const charts = {
  light: ["#2347c9", "#0f9d9a", "#b97c09", "#d23c5b", "#7b3fb4"],
  dark: ["#6684f5", "#14a8a5", "#c98d14", "#e0506d", "#a774e0"],
};
// The CLI needs plain colours: references and mixes come out as broken mappings in @theme.
const srgbToLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const linearToSrgb = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
const toOklab = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => srgbToLinear(parseInt(hex.slice(i, i + 2), 16) / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};
const fromOklab = ([L, A, B]) => {
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  const rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  return "#" + rgb.map((c) => Math.round(Math.min(1, Math.max(0, linearToSrgb(c))) * 255).toString(16).padStart(2, "0")).join("");
};
const resolve = (value, colours) =>
  value
    .replace(/^var\(--([\w-]+)\)$/, (_, k) => colours[k])
    .replace(/^color-mix\(in oklab, var\(--([\w-]+)\) (\d+)%, var\(--([\w-]+)\)\)$/, (_, a, pct, b) => {
      const [x, y, t] = [toOklab(colours[a]), toOklab(colours[b]), pct / 100];
      return fromOklab(x.map((v, i) => v * t + y[i] * (1 - t)));
    });
const fixed = { turquoise: "#0f9d9a", saffron: "#f4b223", pomegranate: "#d23c5b", night: "#0d1a57" };
const mode = (m) => ({ ...brand[m], ...fixed, ...Object.fromEntries(Object.entries(roles).map(([k, v]) => [k, resolve(v, brand[m])])), ...Object.fromEntries(charts[m].map((c, i) => [`chart-${i + 1}`, c])), ...(m === "light" ? { radius: "0.5rem" } : {}) });

const theme = {
  name: "theme",
  type: "registry:theme",
  title: "Mehboob Alam theme",
  description: "The brand colours from the glazed tilework of Lahore's old mosques, mapped onto shadcn's colour names, in light and dark. Install this first.",
  cssVars: {
    theme: { "ease-glide": "cubic-bezier(0.22, 1, 0.36, 1)" },
    light: mode("light"),
    dark: mode("dark"),
  },
  css: {
    "@layer components": {
      // Kit fields on a night-blue panel: white labels, white boxes with night text.
      ".fields-on-night": {
        color: "#fff",
        "--foreground": "#fff",
        "--muted-foreground": "rgb(255 255 255 / 0.82)",
        "--destructive": "#ffc6d0",
        "--primary": "#f4b223",
        "--primary-foreground": "#0d1a57",
        "--input": "rgb(255 255 255 / 0.55)",
      },
      '.fields-on-night :is([data-slot="input-group"], [data-slot="select-trigger"])': {
        color: "#0d1a57",
        background: "#fff",
        "color-scheme": "light",
        "--foreground": "#0d1a57",
        "--muted-foreground": "#4a5a8c",
        "--destructive": "#d23c5b",
        "--input": "#c8d4e6",
      },
      '[data-slot="sidebar"] [data-sidebar="menu-button"][data-active="true"]': { background: "#fff", color: "#0d1a57" },
    },
  },
};

const file = (path, type, target) => ({ path, type, ...(target ? { target } : {}) });
const ui = (name, title, description, extra = {}) => ({
  name,
  type: "registry:ui",
  title,
  description,
  dependencies: ["cn", "class-variance-authority", "radix-ui", ...(extra.dependencies ?? [])],
  registryDependencies: [own("theme"), ...(extra.registryDependencies ?? [])],
  files: [file(`components/ui/${name}.tsx`, "registry:ui")],
});

const items = [
  theme,
  ui("button", "Button", "shadcn's button plus the brand's tile and line variants and an xl size."),
  ui("badge", "Badge", "shadcn's badge in the brand colours."),
  ui("sidebar", "Sidebar", "shadcn's sidebar, night blue in both themes with a white pill for the page you are on.", {
    dependencies: ["lucide-react"],
    registryDependencies: [own("button"), "input", "separator", "sheet", "skeleton", "tooltip", "use-mobile"],
  }),
  {
    name: "forms",
    type: "registry:lib",
    title: "Form helpers",
    description: "FormState, parseForm, formError and formSuccess: server actions that return per-field Zod errors and keep what was typed.",
    dependencies: ["zod"],
    files: [file("lib/forms.ts", "registry:lib")],
  },
  {
    name: "validation",
    type: "registry:lib",
    title: "Validation helpers",
    description: "Shared Zod pieces with plain-English messages: text, email, password, new password, whole number, checkbox, must-tick, date, link, choice and 6-digit code.",
    dependencies: ["zod"],
    files: [file("lib/validation.ts", "registry:lib")],
  },
  {
    name: "zod-form",
    type: "registry:component",
    title: "ZodForm and fields",
    description: "One form for every server action: checks each field as you type with the same Zod schema the server uses, shows errors under each field, and has text, password (show/hide), textarea, select, radio, checkbox, switch, date, file and 6-digit code fields.",
    dependencies: ["zod", "cn", "lucide-react", "sonner", "date-fns"],
    registryDependencies: [own("button"), own("forms"), "alert", "spinner", "calendar", "checkbox", "field", "input", "input-group", "input-otp", "popover", "radio-group", "select", "switch"],
    files: ["form.tsx", "fields.tsx", "index.ts"].map((f) => file(`components/form/${f}`, "registry:component", `components/form/${f}`)),
  },
  {
    name: "blocks",
    type: "registry:block",
    title: "Page blocks",
    description: "Page header with breadcrumbs, stat cards, sections, empty and error states, skeletons for every page shape, status badges, confirm dialog and action buttons, a data table with search and sorting, and Recharts chart cards with a table view. Made for Next.js (uses next/link).",
    dependencies: ["cn", "lucide-react", "sonner", "recharts", "@tanstack/react-table@^8"],
    registryDependencies: [own("button"), own("badge"), own("forms"), "alert-dialog", "breadcrumb", "card", "chart", "dropdown-menu", "empty", "input-group", "skeleton", "spinner", "table", "toggle-group"],
    files: ["page.tsx", "status.tsx", "skeletons.tsx", "error-state.tsx", "actions.tsx", "data-table.tsx", "charts.tsx", "index.ts"].map((f) =>
      file(`components/blocks/${f}`, "registry:component", `components/blocks/${f}`),
    ),
  },
];
items.push({
  name: "kit",
  type: "registry:item",
  title: "The whole kit",
  description: "Everything above in one install: branded components, ZodForm and fields, form helpers and page blocks. Install the theme on its own first: the CLI only replaces an app's existing colours when the theme is installed by itself.",
  registryDependencies: items.map((i) => own(i.name)),
});

writeFileSync(
  new URL("../registry.json", import.meta.url),
  JSON.stringify({ $schema: "https://ui.shadcn.com/schema/registry.json", name: "mehboob-alam", homepage: `${site}/registry`, items }, null, 2) + "\n",
);
console.log(`registry.json: ${items.length} items`);
