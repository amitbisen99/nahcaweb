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

// Events now have the same open/members_only visibility rule as Webinars, so
// this uses the same bespoke-router pattern instead of the generic
// createContentRouter factory (which only distinguishes admin vs anonymous).
export const eventsRouter = Router();

const dateInput = z.coerce.date();

const eventSchema = z.object({
  title: z.string().min(1),
  date: dateInput,
  time: z.string().optional(),
  description: z.string().optional(),
  registrationLink: z.string().optional(),
  priceCents: z.number().int().min(0).nullable().optional(),
  memberPriceCents: z.number().int().min(0).nullable().optional(),
  featuredImageUrl: z.string().nullable().optional(),
  speakers: speakersSchema,
  pages: meetingPagesSchema,
  access: z.enum(["open", "members_only"]).optional(),
  published: z.boolean().optional(),
});

eventsRouter.get(
  "/",
  optionalAuth,
  asyncHandler(async (req, res) => {
    const isAdmin = req.auth?.role === "admin";
    const isMember = Boolean(req.auth);

    const where = isAdmin ? undefined : isMember ? { published: true } : { published: true, access: "open" as const };

    const items = await prisma.event.findMany({ where, orderBy: { date: "asc" } });
    res.json({ items });
  })
);

eventsRouter.get(
  "/:id",
  optionalAuth,
  asyncHandler(async (req, res) => {
    const isAdmin = req.auth?.role === "admin";
    const isMember = Boolean(req.auth);

    const item = await prisma.event.findUnique({ where: { id: Number(req.params.id) } });
    if (!item) return res.status(404).json({ error: "Not found" });
    if (!isAdmin && !item.published) return res.status(404).json({ error: "Not found" });
    if (!isAdmin && !isMember && item.access !== "open") return res.status(404).json({ error: "Not found" });

    res.json({ item });
  })
);

eventsRouter.post(
  "/",
  requireAuth,
  requirePermission("website_content"),
  asyncHandler(async (req, res) => {
    const parsed = eventSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    const problem = scheduleProblem("event", { date: parsed.data.date }) ?? feeProblem(parsed.data);
    if (problem) return res.status(400).json({ error: problem });
    const eventCode = await createEventCode("EVT");
    const item = await prisma.event.create({ data: { ...parsed.data, eventCode } });
    res.status(201).json({ item });
  })
);

eventsRouter.put(
  "/:id",
  requireAuth,
  requirePermission("website_content"),
  asyncHandler(async (req, res) => {
    const parsed = eventSchema.partial().safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    // Publishing alone sends neither a date nor fees, so there is nothing to check.
    if (Object.keys(parsed.data).some((key) => key !== "published")) {
      const existing = await prisma.event.findUnique({ where: { id: Number(req.params.id) } });
      if (!existing) return res.status(404).json({ error: "Not found" });
      const merged = { ...existing, ...parsed.data };
      const problem = scheduleProblem("event", { date: merged.date }, { date: existing.date }) ?? feeProblem(merged);
      if (problem) return res.status(400).json({ error: problem });
    }
    const item = await prisma.event.update({ where: { id: Number(req.params.id) }, data: parsed.data });
    res.json({ item });
  })
);

eventsRouter.delete(
  "/:id",
  requireAuth,
  requirePermission("website_content"),
  asyncHandler(async (req, res) => {
    await prisma.event.delete({ where: { id: Number(req.params.id) } });
    res.status(204).send();
  })
);
