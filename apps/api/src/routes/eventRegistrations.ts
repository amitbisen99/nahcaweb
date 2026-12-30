import { Router } from "express";
import { z } from "zod";
import path from "path";
import fs from "fs";
import ExcelJS from "exceljs";
import { EventRegistrationStatus } from "@prisma/client";
import { prisma } from "../prisma";
import { stripe } from "../lib/stripe";
import { requireAuth, requirePermission } from "../middleware/auth";
import { asyncHandler } from "../lib/asyncHandler";
import { paymentsBypassed } from "../lib/paymentsBypass";
import { activatePayment } from "../lib/paymentActivation";
import { applyCouponDiscount, findValidCoupon, isCouponError } from "../lib/coupons";
import { eventPageUrl, findEventDetailsByCode, findEventOrWebinarByCode } from "../lib/eventCodes";
import { buildEventRegistrationEmail } from "../lib/eventRegistrationEmail";
import { syncEventAttendeeToBrevo } from "../lib/brevoContacts";
import { employmentEntrySchema } from "../lib/memberProfile";
import {
  sendAdminNotification,
  sendEmail,
  EmailAttachment,
} from "../lib/mailer";
import { htmlToPlainText, substituteTagsHtml, substituteTagsPlain } from "../lib/receiptEmail";
import { formatDate } from "../lib/formatDate";
import { uploadsDir } from "../lib/uploadsDir";
import { hasEnded } from "../lib/schedule";
import { eventFeeCents, hasCurrentMembership } from "../lib/eventPricing";

export const eventRegistrationsRouter = Router();

function endedMessage(type: "event" | "webinar") {
  return `This ${type} has already taken place.`;
}

function alreadyJoinedMessage(type: "event" | "webinar") {
  return `You have already joined this ${type}.`;
}

// A confirmed registration for this event/webinar under this email — whether
// it was made as a guest or from the person's account. A pending one (payment
// never finished) doesn't count, so they can still try again.
function findConfirmedRegistration(eventCode: string, email: string, userId?: number) {
  return prisma.eventRegistration.findFirst({
    where: {
      eventCode,
      status: "active",
      OR: [{ email }, { user: { email } }, ...(userId ? [{ userId }] : [])],
    },
  });
}

// Public — resolves an eventCode into the details the join page/form need
// (title, date, fee) without exposing anything but that. Used by both
// events/join/[code]/page.tsx and (indirectly, via param) EventJoinForm.
eventRegistrationsRouter.get(
  "/by-code/:code",
  asyncHandler(async (req, res) => {
    const eventInfo = await findEventOrWebinarByCode(req.params.code);
    if (!eventInfo || !eventInfo.published) {
      return res.status(404).json({ error: "Event not found" });
    }
    res.json({ item: eventInfo });
  })
);

// What the signed-in account would pay. The website only displays this; the
// join routes below work the fee out again themselves.
eventRegistrationsRouter.get(
  "/fee/:code",
  requireAuth,
  asyncHandler(async (req, res) => {
    const eventInfo = await findEventOrWebinarByCode(req.params.code);
    if (!eventInfo || !eventInfo.published) {
      return res.status(404).json({ error: "Event not found" });
    }
    const isMember = await hasCurrentMembership(req.auth!.userId);
    res.json({ isMember, priceCents: eventFeeCents(eventInfo, isMember) });
  })
);

// Subset of the membership questionnaire — everything up through "How did
// you hear about NAHCA?" only, per explicit instruction. The later
// sections (care contexts, board cert, endorsement, org memberships)
// don't apply to a one-off event registration.
const eventProfileSchema = z.object({
  preferredPronouns: z.string().optional(),
  mailingAddress: z.string().optional(),
  phone: z.string().optional(),
  usesWhatsapp: z.boolean().optional(),
  whatsappContactOk: z.boolean().optional(),
  religiousTraditions: z.array(z.string()).optional(),
  religiousTraditionOther: z.string().optional(),
  primaryRole: z.enum(["chaplain", "student", "other"]).optional(),
  primaryRoleOther: z.string().max(100).optional(),
  employment: z.array(employmentEntrySchema).optional(),
  hearAboutUs: z.string().optional(),
  hearAboutUsOther: z.string().optional(),
});

// Shared by both the guest and member paid-join paths below.
function eventJoinSuccessUrl(eventCode: string): string {
  return `${process.env.WEB_ORIGIN}/events/join/${eventCode}?status=success`;
}

async function createEventCheckoutSession(opts: {
  eventCode: string;
  eventTitle: string;
  email: string;
  priceCents: number;
  paymentId: number;
}) {
  return stripe.checkout.sessions.create({
    mode: "payment",
    payment_method_types: ["card"],
    customer_email: opts.email,
    line_items: [
      {
        price_data: {
          currency: "usd",
          product_data: { name: `NAHCA — ${opts.eventTitle}` },
          unit_amount: opts.priceCents,
        },
        quantity: 1,
      },
    ],
    success_url: eventJoinSuccessUrl(opts.eventCode),
    cancel_url: `${process.env.WEB_ORIGIN}/events/join/${opts.eventCode}?status=cancelled`,
    metadata: { paymentId: String(opts.paymentId) },
  });
}

// The registration form. Guests use it with no login, no password (client's
// explicit requirement, same guest pattern as POST /donations); signed-in
// accounts without a current membership fill in the same form at /account.
// The answers are kept on the registration only, never copied to the account's
// profile. Applies an event-scoped coupon if given, then mirrors
// memberships.ts's priceCents === 0 handling exactly: free (or comped-to-$0)
// registrations activate immediately and skip Stripe; everything else gets a
// real Checkout session.
const joinSchema = z.object({
  eventCode: z.string().min(1),
  name: z.string().min(1),
  email: z.string().email(),
  couponCode: z.string().optional(),
  profile: eventProfileSchema.optional(),
});

const joinWithForm = asyncHandler(async (req, res) => {
    const parsed = joinSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    const { eventCode, name, couponCode, profile } = parsed.data;

    // req.auth is only set on /account. An account registers under its own email.
    const account = req.auth ? await prisma.user.findUnique({ where: { id: req.auth.userId } }) : null;
    if (req.auth && !account) return res.status(404).json({ error: "User not found" });
    const email = account?.email ?? parsed.data.email;

    const eventInfo = await findEventOrWebinarByCode(eventCode);
    if (!eventInfo || !eventInfo.published) {
      return res.status(404).json({ error: "Event not found" });
    }

    if (hasEnded(eventInfo)) return res.status(400).json({ error: endedMessage(eventInfo.type) });

    if (await findConfirmedRegistration(eventCode, email, account?.id)) {
      return res.status(409).json({ error: alreadyJoinedMessage(eventInfo.type) });
    }

    // A guest always pays the non-member fee — members get theirs by signing in.
    const basePriceCents = eventFeeCents(eventInfo, account ? await hasCurrentMembership(account.id) : false);

    let couponId: number | null = null;
    let priceCents = basePriceCents;
    if (couponCode) {
      const result = await findValidCoupon(couponCode, { eventCode });
      if (isCouponError(result)) return res.status(result.status).json({ error: result.message });
      couponId = result.id;
      priceCents = applyCouponDiscount(basePriceCents, result);
    }

    // A typed role is saved in primaryRole itself, so it shows wherever roles do.
    const { primaryRoleOther, ...answers } = profile ?? {};
    const typedRole = primaryRoleOther?.trim();

    const registration = await prisma.eventRegistration.create({
      data: {
        eventCode,
        userId: account?.id,
        name,
        email,
        status: "pending",
        ...answers,
        ...(answers.primaryRole === "other" ? { primaryRole: typedRole ? `Other — ${typedRole}` : "Other" } : {}),
      },
    });

    const payment = await prisma.payment.create({
      data: {
        eventRegistrationId: registration.id,
        userId: account?.id,
        couponId,
        type: "event",
        amountCents: priceCents,
        status: "pending",
      },
    });

    if (paymentsBypassed()) {
      await activatePayment(payment.id, `bypass-${Date.now()}`);
      return res.status(201).json({ checkoutUrl: eventJoinSuccessUrl(eventCode) });
    }

    if (priceCents === 0) {
      await activatePayment(payment.id, `comp-${Date.now()}`);
      return res.status(201).json({ checkoutUrl: eventJoinSuccessUrl(eventCode) });
    }

    const session = await createEventCheckoutSession({
      eventCode,
      eventTitle: eventInfo.title,
      email,
      priceCents,
      paymentId: payment.id,
    });

    await prisma.payment.update({
      where: { id: payment.id },
      data: { stripeRef: session.id },
    });

    res.status(201).json({ checkoutUrl: session.url });
});

eventRegistrationsRouter.post("/", joinWithForm);
eventRegistrationsRouter.post("/account", requireAuth, joinWithForm);

// Signed-in account — no form to re-fill (we already have their details). A
// current member pays the member fee, anyone else the non-member fee.
// A paid join accepts the same optional coupon a guest can enter (the
// client's "have a coupon?" popup on the Join button, see JoinButton.tsx —
// applied the same way findValidCoupon/applyCouponDiscount handle it for
// guests). Free events/webinars still join instantly with no payment step
// at all — no coupon prompt either, since there's nothing to discount.
// Idempotent: an already-active registration is returned as-is instead of
// charging again; an abandoned pending attempt is retried fresh.
const quickJoinSchema = z.object({
  eventCode: z.string().min(1),
  couponCode: z.string().optional(),
});

eventRegistrationsRouter.post(
  "/quick-join",
  requireAuth,
  asyncHandler(async (req, res) => {
    const parsed = quickJoinSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    const { eventCode, couponCode } = parsed.data;

    const eventInfo = await findEventOrWebinarByCode(eventCode);
    if (!eventInfo || !eventInfo.published) {
      return res.status(404).json({ error: "Event not found" });
    }

    const user = await prisma.user.findUnique({ where: { id: req.auth!.userId } });
    if (!user) return res.status(404).json({ error: "User not found" });

    if (hasEnded(eventInfo)) return res.status(400).json({ error: endedMessage(eventInfo.type) });

    if (await findConfirmedRegistration(eventCode, user.email, user.id)) {
      return res.status(409).json({ error: alreadyJoinedMessage(eventInfo.type) });
    }

    const basePriceCents = eventFeeCents(eventInfo, await hasCurrentMembership(user.id));

    if (basePriceCents === 0) {
      const registration = await prisma.eventRegistration.create({
        data: { eventCode, userId: user.id, status: "active" },
      });

      // Free for a member, so it never goes through activatePayment — add them to
      // the Brevo attendees list here.
      await syncEventAttendeeToBrevo(user.email, user.name);

      const details = await findEventDetailsByCode(eventCode);
      const email = buildEventRegistrationEmail({
        attendeeName: user.name,
        type: eventInfo.type,
        title: eventInfo.title,
        date: eventInfo.date,
        time: eventInfo.time,
        endTime: eventInfo.endTime,
        timezone: eventInfo.timezone,
        pageUrl: eventPageUrl(eventInfo.type, eventInfo.id),
        joinLink: details?.joinLink ?? null,
        description: details?.description ?? null,
        calendarUid: `${eventInfo.type}-${eventInfo.id}`,
      });
      await sendEmail({
        to: user.email,
        subject: email.subject,
        body: email.body,
        html: email.html,
        attachments: email.attachments,
      });
      await sendAdminNotification(
        `New event registration — ${eventInfo.title}`,
        `${user.name} (${user.email}) joined "${eventInfo.title}" — existing member, no fee for this event.`
      );

      return res.status(201).json({ registration });
    }

    let couponId: number | null = null;
    let priceCents = basePriceCents;
    if (couponCode) {
      const result = await findValidCoupon(couponCode, { eventCode });
      if (isCouponError(result)) return res.status(result.status).json({ error: result.message });
      couponId = result.id;
      priceCents = applyCouponDiscount(basePriceCents, result);
    }

    const registration = await prisma.eventRegistration.create({
      data: { eventCode, userId: user.id, status: "pending" },
    });

    const payment = await prisma.payment.create({
      data: {
        eventRegistrationId: registration.id,
        userId: user.id,
        couponId,
        type: "event",
        amountCents: priceCents,
        status: "pending",
      },
    });

    if (paymentsBypassed()) {
      await activatePayment(payment.id, `bypass-${Date.now()}`);
      return res.status(201).json({ checkoutUrl: eventJoinSuccessUrl(eventCode) });
    }

    if (priceCents === 0) {
      await activatePayment(payment.id, `comp-${Date.now()}`);
      return res.status(201).json({ checkoutUrl: eventJoinSuccessUrl(eventCode) });
    }

    const session = await createEventCheckoutSession({
      eventCode,
      eventTitle: eventInfo.title,
      email: user.email,
      priceCents,
      paymentId: payment.id,
    });

    await prisma.payment.update({
      where: { id: payment.id },
      data: { stripeRef: session.id },
    });

    res.status(201).json({ checkoutUrl: session.url });
  })
);

// The logged-in user's own registrations — every event and webinar they
// signed up for, for the member portal's "Events & Webinars" page. Covers
// both their account's quick-joins and any guest registration made earlier
// with the same email address. Registered under /me, before the admin /:id
// route below, so "me" is never read as an id.
eventRegistrationsRouter.get(
  "/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({
      where: { id: req.auth!.userId },
      select: { email: true },
    });
    if (!user) return res.status(404).json({ error: "User not found" });

    const registrations = await prisma.eventRegistration.findMany({
      where: { OR: [{ userId: req.auth!.userId }, { email: user.email }] },
      orderBy: { createdAt: "desc" },
    });
    if (registrations.length === 0) return res.json({ items: [] });

    const codes = [...new Set(registrations.map((r) => r.eventCode))];
    const [events, webinars] = await Promise.all([
      prisma.event.findMany({ where: { eventCode: { in: codes }, published: true } }),
      prisma.webinar.findMany({ where: { eventCode: { in: codes }, published: true } }),
    ]);
    const eventByCode = new Map(events.map((e) => [e.eventCode, e]));
    const webinarByCode = new Map(webinars.map((w) => [w.eventCode, w]));

    // One row per event/webinar even if they somehow registered twice —
    // the confirmed registration wins over a pending one.
    const seen = new Map<string, (typeof registrations)[number]>();
    for (const r of registrations) {
      const prev = seen.get(r.eventCode);
      if (!prev || (prev.status !== "active" && r.status === "active")) seen.set(r.eventCode, r);
    }

    const items = [];
    for (const r of seen.values()) {
      const event = eventByCode.get(r.eventCode);
      const webinar = webinarByCode.get(r.eventCode);
      if (event) {
        items.push({
          registrationId: r.id,
          status: r.status,
          registeredAt: r.createdAt,
          eventCode: r.eventCode,
          type: "event" as const,
          id: event.id,
          title: event.title,
          date: event.date,
          time: event.time,
          description: event.description,
          // Only a confirmed attendee gets the outside link.
          link: r.status === "active" ? event.registrationLink : null,
        });
      } else if (webinar) {
        items.push({
          registrationId: r.id,
          status: r.status,
          registeredAt: r.createdAt,
          eventCode: r.eventCode,
          type: "webinar" as const,
          id: webinar.id,
          title: webinar.title,
          date: webinar.date,
          time: webinar.time,
          endTime: webinar.endTime,
          timezone: webinar.timezone,
          description: webinar.description,
          link: r.status === "active" ? webinar.zoomOrYoutubeLink : null,
        });
      }
    }

    res.json({ items });
  })
);

// Admin — attendee list for one event/webinar, and single-attendee detail.

const DEFAULT_PAGE_SIZE = 10;

// What attendee routes need from the account behind a registration, if any.
const attendeeUserSelect = {
  id: true,
  name: true,
  email: true,
  profile: { select: { phone: true } },
  memberships: { where: { status: "active" as const }, select: { id: true }, take: 1 },
} as const;

// Guest = no account, Member = account with an active membership, General user =
// account without one. Same meaning as on the Event Attendees page.
function attendeeType(user: { memberships: unknown[] } | null) {
  if (!user) return "Guest";
  return user.memberships.length > 0 ? "Member" : "General user";
}

eventRegistrationsRouter.get(
  "/",
  requireAuth,
  requirePermission("website_content"),
  asyncHandler(async (req, res) => {
    const eventCode = typeof req.query.eventCode === "string" ? req.query.eventCode : "";
    if (!eventCode) return res.status(400).json({ error: "eventCode is required" });

    // Used by the Receipt Email compose page to show how many attendees
    // are actually eligible ("active") without paginating through everyone.
    const statusParam = req.query.status;
    const status: EventRegistrationStatus | undefined =
      statusParam === "active" ? "active" : statusParam === "pending" ? "pending" : undefined;
    const where = { eventCode, ...(status ? { status } : {}) };

    const page = Math.max(1, Number(req.query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || DEFAULT_PAGE_SIZE));

    const [registrations, total] = await Promise.all([
      prisma.eventRegistration.findMany({
        where,
        include: { user: { select: attendeeUserSelect }, payment: true },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.eventRegistration.count({ where }),
    ]);

    res.json({
      registrations: registrations.map((r) => ({ ...r, attendeeType: attendeeType(r.user) })),
      total,
      page,
      pageSize,
    });
  })
);

// Admin — export every attendee of one event/webinar as an .xlsx file.
// Registered before "/:id" below so "export" is never matched as an id
// there (Express matches routes in registration order, and "/:id" would
// otherwise catch this path first and 400 on Number("export")).
eventRegistrationsRouter.get(
  "/export",
  requireAuth,
  requirePermission("website_content"),
  asyncHandler(async (req, res) => {
    const eventCode = typeof req.query.eventCode === "string" ? req.query.eventCode : "";
    if (!eventCode) return res.status(400).json({ error: "eventCode is required" });

    const eventInfo = await findEventOrWebinarByCode(eventCode);

    // Unpaginated — an export is expected to cover every attendee, not just
    // whatever page the admin happened to be viewing.
    const registrations = await prisma.eventRegistration.findMany({
      where: { eventCode },
      include: { user: { select: attendeeUserSelect }, payment: true },
      orderBy: { createdAt: "desc" },
    });

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Attendees");
    sheet.columns = [
      { header: "Name", key: "name", width: 28 },
      { header: "Email", key: "email", width: 32 },
      { header: "Mobile No.", key: "phone", width: 18 },
      { header: "Type", key: "type", width: 14 },
      { header: "Amount Paid", key: "amountPaid", width: 14 },
      { header: "Joined", key: "joined", width: 16 },
    ];
    sheet.getRow(1).font = { bold: true };

    for (const r of registrations) {
      sheet.addRow({
        name: r.name ?? r.user?.name ?? "—",
        email: r.email ?? r.user?.email ?? "—",
        // Someone who filled in the form is shown as they answered it.
        phone: (r.name ? r.phone : r.user?.profile?.phone) ?? "—",
        type: attendeeType(r.user),
        amountPaid: r.payment ? `$${(r.payment.amountCents / 100).toFixed(2)}` : "—",
        joined: formatDate(r.createdAt),
      });
    }

    const buffer = await workbook.xlsx.writeBuffer();
    // Strip anything but the title's own characters so a title full of
    // emoji/punctuation can't produce a broken or unsafe filename.
    const safeTitle = (eventInfo?.title ?? eventCode).replace(/[^a-z0-9 _-]+/gi, "").trim() || eventCode;
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="${safeTitle} - Attendees.xlsx"`);
    res.send(Buffer.from(buffer));
  })
);

eventRegistrationsRouter.get(
  "/:id",
  requireAuth,
  requirePermission("website_content"),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: "Invalid id" });

    const registration = await prisma.eventRegistration.findUnique({
      where: { id },
      include: { user: { select: attendeeUserSelect }, payment: true },
    });
    if (!registration) return res.status(404).json({ error: "Not found" });

    res.json({ registration: { ...registration, attendeeType: attendeeType(registration.user) } });
  })
);

// Admin — the Receipt Email feature: compose a subject/body (with {{name}}
// and {{event_name}} tags) and an optional PDF, send it to every currently
// "active" attendee of this event/webinar. Only active registrations count
// as attendees here — a still-pending one never completed their
// registration/payment, so there's nothing to send them a receipt for.
const sendReceiptEmailSchema = z.object({
  subject: z.string().min(1),
  bodyHtml: z.string().min(1),
  // The /uploads URL of a PDF already uploaded via POST /uploads (same
  // upload endpoint the generic content forms use) — optional, an admin
  // may want to send a text-only note with no attachment.
  attachmentUrl: z.string().min(1).optional(),
});

eventRegistrationsRouter.post(
  "/:eventCode/send-receipt-email",
  requireAuth,
  requirePermission("website_content"),
  asyncHandler(async (req, res) => {
    const parsed = sendReceiptEmailSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    const { eventCode } = req.params;
    const { subject, bodyHtml, attachmentUrl } = parsed.data;

    const eventInfo = await findEventOrWebinarByCode(eventCode);
    if (!eventInfo) return res.status(404).json({ error: "Event not found" });

    const registrations = await prisma.eventRegistration.findMany({
      where: { eventCode, status: "active" },
      include: { user: { select: { name: true, email: true } } },
    });

    const recipients: { name: string; email: string }[] = [];
    for (const r of registrations) {
      const name = r.name ?? r.user?.name;
      const email = r.email ?? r.user?.email;
      if (name && email) recipients.push({ name, email });
    }

    if (recipients.length === 0) {
      return res.status(400).json({ error: "There are no active attendees to email yet." });
    }

    let attachments: EmailAttachment[] | undefined;
    if (attachmentUrl) {
      // Uploaded files are stored under a randomized name — give the
      // recipient a friendlier attachment filename instead.
      const storedFilename = path.basename(attachmentUrl);
      const filePath = path.join(uploadsDir, storedFilename);
      try {
        const fileBuffer = await fs.promises.readFile(filePath);
        // Defense in depth: the web app's form action already rejects a
        // >4MB attachment before it's even uploaded, but this route can be
        // called directly too. Brevo's own documented limit for a
        // transactional email attachment is under 4MB
        // (https://help.brevo.com/hc/en-us/articles/4402811730962) — well
        // below the general /uploads endpoint's 10MB cap, which exists for
        // a different purpose (content images) and isn't Brevo-aware.
        // Catching it here means one clean error instead of every
        // recipient failing individually once the send loop hits Brevo.
        if (fileBuffer.length > 4 * 1024 * 1024) {
          return res.status(400).json({ error: "Attachment is too large — Brevo only accepts attachments under 4MB." });
        }
        const ext = path.extname(storedFilename) || ".pdf";
        attachments = [{ name: `Receipt${ext}`, content: fileBuffer.toString("base64") }];
      } catch {
        return res.status(400).json({ error: "Could not read the attached file — please re-upload it." });
      }
    }

    const admin = await prisma.user.findUnique({ where: { id: req.auth!.userId } });

    let sent = 0;
    const failed: { email: string; error: string }[] = [];

    for (const recipient of recipients) {
      const values = { name: recipient.name, event_name: eventInfo.title };
      try {
        await sendEmail({
          to: recipient.email,
          subject: substituteTagsPlain(subject, values),
          body: htmlToPlainText(substituteTagsHtml(bodyHtml, values)),
          html: substituteTagsHtml(bodyHtml, values),
          attachments,
        });
        sent++;
      } catch (err) {
        failed.push({ email: recipient.email, error: err instanceof Error ? err.message : "Unknown error" });
      }
    }

    await prisma.receiptEmailLog.create({
      data: {
        eventCode,
        subject,
        sentByEmail: admin?.email ?? "unknown",
        sentCount: sent,
        failedCount: failed.length,
      },
    });

    res.json({ sent, failed });
  })
);

eventRegistrationsRouter.get(
  "/:eventCode/receipt-email-logs",
  requireAuth,
  requirePermission("website_content"),
  asyncHandler(async (req, res) => {
    const logs = await prisma.receiptEmailLog.findMany({
      where: { eventCode: req.params.eventCode },
      orderBy: { createdAt: "desc" },
      take: 20,
    });
    res.json({ logs });
  })
);
