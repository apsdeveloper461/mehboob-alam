import { z } from "zod";
import { REGION_CODES } from "@/lib/crm/finder-parse";

/** What the lead finder's forms and buttons send. */

const words = (label: string) => z.string().trim().min(2, `Add ${label}.`).max(80, "Keep this under 80 characters.");

export const finderSearchSchema = z.object({
  what: words("the kind of business, such as dentists"),
  place: words("a town or area"),
  region: z.union([z.literal(""), z.enum(REGION_CODES as [string, ...string[]])]),
  pageToken: z.string().max(2000).optional(),
  searchId: z.coerce.number().int().positive().optional(),
});
export type FinderSearchInput = z.infer<typeof finderSearchSchema>;

export const placeIdSchema = z.string().trim().min(1).max(300);

export const foundLeadSchema = z.object({
  placeId: placeIdSchema,
  business: z.string().trim().min(1, "A business has no name.").max(200),
  link: z.url({ protocol: /^https?$/ }).max(500),
  email: z.union([z.literal(""), z.email().max(200)]),
  phone: z.string().trim().max(50),
  score: z.number().int().min(0).max(100).nullable(),
  problems: z.array(z.object({ title: z.string().max(200), detail: z.string().max(500) })).max(5),
});

export const addFoundSchema = z.object({
  leads: z.array(foundLeadSchema).min(1, "Pick at least one business.").max(60),
  what: words("the kind of business"),
  place: words("a town or area"),
  region: finderSearchSchema.shape.region,
  sequenceId: z.number().int().positive().nullable(),
});

export const finderLimitSchema = z.coerce.number().int("Use a whole number.").min(1, "Use 1 or more.").max(100_000);
