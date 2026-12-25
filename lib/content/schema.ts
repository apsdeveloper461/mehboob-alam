import { z } from "zod";

/** The four layers of a product. Their colours and order are the backbone of the design. */
export const LAYERS = ["interface", "api", "data", "services"] as const;
export type LayerKey = (typeof LAYERS)[number];

export const LAYER_LABELS: Record<LayerKey, string> = {
  interface: "Interface",
  api: "API",
  data: "Data",
  services: "Services",
};

export const KINDS = ["client", "product", "university", "practice"] as const;
export type Kind = (typeof KINDS)[number];

export const KIND_LABELS: Record<Kind, string> = {
  client: "Client work",
  product: "Own products",
  university: "University",
  practice: "Practice and labs",
};

const text = (max: number) => z.string().trim().max(max);
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Use the format YYYY-MM");

/** Only web, mail, phone and same-site links may be saved, so a bad paste can't become a script link. */
const link = z
  .string()
  .trim()
  .max(500)
  .refine((v) => v === "" || /^(https?:\/\/|mailto:|tel:|\/(?!\/))/i.test(v), "Start links with https://");

const image = z.object({ src: link, alt: text(300) });

const layer = z.object({ tools: z.array(text(60)).max(20), note: text(300) });

export const projectSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(1, "Add a page address")
    .max(80)
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use lowercase letters, numbers and hyphens")
    .refine((v) => v !== "new", "Pick a different address"),
  title: text(120).min(1, "Add a title"),
  tagline: text(220),
  description: text(6000),
  kind: z.enum(KINDS),
  date: month,
  role: text(400),
  published: z.boolean(),
  featured: z.boolean(),
  inHero: z.boolean(),
  isFork: z.boolean(),
  cover: link,
  gallery: z.array(image).max(20),
  layers: z.object({ interface: layer, api: layer, data: layer, services: layer }),
  features: z.array(text(300)).max(20),
  live: link,
  repos: z.array(z.object({ label: text(60), url: link })).max(8),
  video: link,
  docs: link,
  /** When it was last saved in the CMS. Search engines are told, so they know what to read again. */
  changed: z.string().default(""),
});
export type Project = z.infer<typeof projectSchema>;

export const experienceSchema = z.object({
  id: text(60).min(1),
  role: text(120).min(1, "Add a role"),
  org: text(120).min(1, "Add an organisation"),
  type: z.enum(["work", "leadership", "education"]),
  start: month,
  end: z.union([month, z.literal("")]),
  location: text(120),
  points: z.array(text(500)).max(12),
});
export type Experience = z.infer<typeof experienceSchema>;

export const profileSchema = z.object({
  name: text(80).min(1, "Add your name"),
  nameUrdu: text(80),
  role: text(120),
  headline: text(120),
  intro: text(500),
  about: text(3000),
  /** Short labels under the about text. */
  focus: z.array(text(60)).max(12).default([]),
  location: text(120),
  email: z.union([z.email("Enter a valid email address"), z.literal("")]),
  phone: text(40),
  available: z.boolean(),
  availability: text(160),
  photo: link,
  photoAlt: text(200),
  cv: link,
  socials: z.array(z.object({ label: text(40), url: link })).max(10),
});
export type Profile = z.infer<typeof profileSchema>;

export const seoSchema = z.object({
  title: text(70).min(1, "Add a page title"),
  description: text(200),
  keywords: z.array(text(60)).max(30),
  /** The code Google Search Console gives you to prove the site is yours. */
  googleCode: text(300)
    .default("")
    .transform((v) => v.match(/content=["']([^"']+)["']/)?.[1] ?? v),
});

export const servicesSchema = z.array(z.object({ title: text(100).min(1), body: text(500) })).max(12);
export const skillsSchema = z.object({
  interface: z.array(text(60)).max(40),
  api: z.array(text(60)).max(40),
  data: z.array(text(60)).max(40),
  services: z.array(text(60)).max(40),
});

/** Headings and standing lines on the public pages. */
export const DEFAULT_COPY = {
  workHeading: "Selected work",
  experienceHeading: "Experience",
  skillsHeading: "What I work with",
  layerLines: {
    interface: "What people see and touch.",
    api: "The rules, and who may do what.",
    data: "What has to still be true tomorrow.",
    services: "AI, payments and everything plugged in.",
  },
  servicesHeading: "What you can hire me for",
  aboutHeading: "About me",
  contactHeading: "Tell me what you’re building",
  contactThanks: "Thanks for writing. I read every message and reply by email.",
  allWorkHeading: "All work",
  allWorkIntro:
    "Client products, things I built for myself, university projects, and the small repositories I learned from.",
};

const heading = text(80).min(1, "Add a heading");
export const copySchema = z.object({
  workHeading: heading,
  experienceHeading: heading,
  skillsHeading: heading,
  layerLines: z.object({ interface: text(160), api: text(160), data: text(160), services: text(160) }),
  servicesHeading: heading,
  aboutHeading: heading,
  contactHeading: heading,
  contactThanks: text(300),
  allWorkHeading: heading,
  allWorkIntro: text(400),
});
export type Copy = z.infer<typeof copySchema>;

export const contentSchema = z.object({
  version: z.number().int().nonnegative(),
  updatedAt: z.string(),
  copy: copySchema.default(DEFAULT_COPY),
  profile: profileSchema,
  seo: seoSchema,
  services: servicesSchema,
  skills: skillsSchema,
  experience: z.array(experienceSchema).max(60),
  projects: z.array(projectSchema).max(400),
});
export type Content = z.infer<typeof contentSchema>;

/** Parts of the content that the CMS saves on their own. */
export const sectionSchemas = {
  copy: copySchema,
  profile: profileSchema,
  seo: seoSchema,
  services: servicesSchema,
  skills: skillsSchema,
  experience: z.array(experienceSchema).max(60),
} as const;
export type SectionKey = keyof typeof sectionSchemas;

export const messageSchema = z.object({
  id: z.string(),
  receivedAt: z.string(),
  name: text(100).min(1, "Enter your name"),
  email: z.email("Enter a valid email address").max(200),
  service: text(100),
  message: text(4000).min(10, "Tell me a little more, at least 10 characters"),
  read: z.boolean(),
});
export type Message = z.infer<typeof messageSchema>;
