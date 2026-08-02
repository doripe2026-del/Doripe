import { z } from "zod";

const common = {
  campaignCode: z.string().regex(/^dori-0(?:0[1-9]|1\d|20)$/).optional(),
};

export const LandingEventSchema = z.discriminatedUnion("type", [
  z.object({ ...common, type: z.literal("page_view"), route: z.enum(["/", "/company", "/business"]) }).strict(),
  z.object({
    ...common,
    type: z.literal("cta_click"),
    route: z.literal("/"),
    ctaLocation: z.enum(["header", "hero", "variety", "final", "mobile"]),
  }).strict(),
  z.object({
    ...common,
    type: z.literal("section_view"),
    route: z.literal("/"),
    section: z.enum(["discovery", "verification", "route", "replacement", "final"]),
    step: z.number().int().min(1).max(5),
  }).strict(),
]);
