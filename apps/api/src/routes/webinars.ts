import { Router } from "express";
import { z } from "zod";
import { prisma } from "../prisma";
import { requireAuth, requirePermission, optionalAuth } from "../middleware/auth";
import { asyncHandler } from "../lib/asyncHandler";
import { speakersSchema } from "../lib/speakers";
import { createEventCode } from "../lib/eventCodes";
import { scheduleProblem } from "../lib/schedule";
import { feeProblem } from "../lib/eventPricing";
import { meetingPagesSchema } from "../lib/meetingPages";

// Webinars have a visibility rule the other content types don't: "open" ones
// are public, "members_only" ones require any logged-in account (not just
// admin) — so this doesn't fit the generic createContentRouter factory,
// which only distinguishes admin vs anonymous.
export const webinarsRouter = Router();

const webinarSchema = z.object({
  title: z.string().min(1),
  // Date, start time, end time and timezone are all required, checked by
  // scheduleProblem below (publishing alone doesn't resend them).
  date: z.coerce.date().optional(),
  time: z.string().optional(),
  endTime: z.string().optional(),
  timezone: z.string().optional(),
  description: z.string().optional(),
  zoomOrYoutubeLink: z.string().optional(),
  priceCents: z.number().int().min(0).nullable().optional(),
  memberPriceCents: z.number().int().min(0).nullable().optional(),
  speakerInfo: z.string().optional(),
  speakers: speakersSchema,
  featuredImageUrl: z.string().nullable().optional(),
  pages: meetingPagesSchema,
  access: z.enum(["open", "members_only"]).optional(),
  published: z.boolean().optional(),
});

webinarsRouter.get(
  "/",
  optionalAuth,
  asyncHandler(async (req, res) => {
    const isAdmin = req.auth?.role === "admin";
    const isMember = Boolean(req.auth);

    const where = isAdmin ? undefined : isMember ? { published: true } : { published: true, access: "open" as const };

    const items = await prisma.webinar.findMany({ where, orderBy: { createdAt: "desc" } });
    res.json({ items });
  })
);

webinarsRouter.get(
  "/:id",
  optionalAuth,
  asyncHandler(async (req, res) => {
    const isAdmin = req.auth?.role === "admin";
    const isMember = Boolean(req.auth);

    const item = await prisma.webinar.findUnique({ where: { id: Number(req.params.id) } });
    if (!item) return res.status(404).json({ error: "Not found" });
    if (!isAdmin && !item.published) return res.status(404).json({ error: "Not found" });
    if (!isAdmin && !isMember && item.access !== "open") return res.status(404).json({ error: "Not found" });

    res.json({ item });
  })
);

webinarsRouter.post(
  "/",
  requireAuth,
  requirePermission("website_content"),
  asyncHandler(async (req, res) => {
    const parsed = webinarSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    const problem =
      scheduleProblem("webinar", { ...parsed.data, date: parsed.data.date ?? null }) ?? feeProblem(parsed.data);
    if (problem) return res.status(400).json({ error: problem });
    const eventCode = await createEventCode("WEB");
    const item = await prisma.webinar.create({ data: { ...parsed.data, eventCode } });
    res.status(201).json({ item });
  })
);

webinarsRouter.put(
  "/:id",
  requireAuth,
  requirePermission("website_content"),
  asyncHandler(async (req, res) => {
    const parsed = webinarSchema.partial().safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    const existing = await prisma.webinar.findUnique({ where: { id: Number(req.params.id) } });
    if (!existing) return res.status(404).json({ error: "Not found" });
    if (Object.keys(parsed.data).some((key) => key !== "published")) {
      const merged = { ...existing, ...parsed.data };
      const problem = scheduleProblem("webinar", merged, existing) ?? feeProblem(merged);
      if (problem) return res.status(400).json({ error: problem });
    }
    const item = await prisma.webinar.update({ where: { id: Number(req.params.id) }, data: parsed.data });
    res.json({ item });
  })
);

webinarsRouter.delete(
  "/:id",
  requireAuth,
  requirePermission("website_content"),
  asyncHandler(async (req, res) => {
    await prisma.webinar.delete({ where: { id: Number(req.params.id) } });
    res.status(204).send();
  })
);
