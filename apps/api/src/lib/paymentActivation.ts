import { prisma } from "../prisma";
import {
  buildDonationAdminNotificationBody,
  buildDonationReceiptBody,
  buildInstitutionCodesEmailBody,
  buildMembershipAdminNotificationBody,
  buildMembershipReceiptBody,
  buildProductOrderReceiptBody,
  sendAdminNotification,
  sendEmail,
} from "./mailer";
import { TIER_LABELS, TIER_TERM_MONTHS, getMembershipPlan } from "./membershipTiers";
import { redeemCoupon } from "./coupons";
import { createCodeBatch } from "./institutions";
import { syncEventAttendeeToBrevo, syncMemberToBrevo } from "./brevoContacts";
import { eventPageUrl, findEventDetailsByCode } from "./eventCodes";
import { buildEventRegistrationEmail } from "./eventRegistrationEmail";
import { buildDonationTaxReceiptPdf } from "./taxReceiptPdf";

// Shared by the Stripe webhook (real payments) and the payments-bypass paths
// (demo/staging without Stripe configured) — marks a Payment succeeded and
// activates whatever it's attached to (a Donation receipt, a Membership, or
// an EventRegistration). stripeSubscriptionId is only relevant for
// institutional memberships (a recurring subscription) — everything else is
// a one-time payment.
export async function activatePayment(paymentId: number, stripeRef: string, stripeSubscriptionId?: string) {
  const payment = await prisma.payment.update({
    where: { id: paymentId },
    data: { status: "succeeded", stripeRef },
    include: {
      donation: true,
      membership: { include: { user: true } },
      eventRegistration: { include: { user: true } },
      productOrder: { include: { product: true, buyer: true } },
    },
  });

  if (payment.couponId) {
    await redeemCoupon(payment.couponId);
  }

  if (payment.donation) {
    const donationDate = new Date();
    const body = buildDonationReceiptBody({
      donorName: payment.donation.donorName,
      amountCents: payment.amountCents,
      purpose: payment.donation.purpose,
      paymentRef: stripeRef,
      date: donationDate,
    });

    await prisma.receipt.create({
      data: { paymentId: payment.id, emailBody: body },
    });

    // Tax-deductible donation letter, attached to the donor's own receipt
    // email. Generated best-effort, same reasoning as the admin
    // notification below: a PDF-generation bug must never block the
    // donor's receipt email itself from going out — better a receipt email
    // without its attachment (loudly logged, so it's not silently missed)
    // than no email at all.
    let taxReceiptAttachment: { name: string; content: string } | undefined;
    try {
      const taxReceiptPdf = await buildDonationTaxReceiptPdf({
        donorName: payment.donation.donorName,
        donorAddress: payment.donation.address,
        amountCents: payment.amountCents,
        date: donationDate,
      });
      taxReceiptAttachment = { name: "NAHCA Tax Receipt.pdf", content: taxReceiptPdf.toString("base64") };
    } catch (err) {
      console.error(`Failed to generate tax receipt PDF for payment ${payment.id}:`, err);
    }

    await sendEmail({
      to: payment.donation.donorEmail,
      subject: "Your donation receipt — NAHCA",
      body,
      attachments: taxReceiptAttachment ? [taxReceiptAttachment] : undefined,
    });

    // Internal notification — best-effort, same reasoning as the membership
    // one below: shouldn't fail the donor's own receipt, which already sent.
    const adminEmail = process.env.ADMIN_NOTIFICATION_EMAIL;
    if (adminEmail) {
      try {
        const adminBody = buildDonationAdminNotificationBody({
          donorName: payment.donation.donorName,
          donorEmail: payment.donation.donorEmail,
          amountCents: payment.amountCents,
          purpose: payment.donation.purpose,
          recurring: payment.donation.recurring,
          paymentRef: stripeRef,
          date: donationDate,
        });

        await sendEmail({
          to: adminEmail,
          subject: `New donation — ${payment.donation.donorName}`,
          body: adminBody,
        });
      } catch (err) {
        console.error("Failed to send admin donation notification:", err);
      }
    }
  }

  if (payment.membership) {
    const startDate = new Date();
    const endDate = new Date(startDate);
    endDate.setMonth(endDate.getMonth() + TIER_TERM_MONTHS[payment.membership.type]);

    await prisma.membership.update({
      where: { id: payment.membership.id },
      data: { status: "active", startDate, endDate, stripeSubscriptionId },
    });

    const plan = await getMembershipPlan(payment.membership.type);

    const body = buildMembershipReceiptBody({
      memberName: payment.membership.user.name,
      tierLabel: plan?.name ?? TIER_LABELS[payment.membership.type],
      amountCents: payment.amountCents,
      paymentRef: stripeRef,
      startDate,
      endDate,
    });

    await prisma.receipt.create({
      data: { paymentId: payment.id, emailBody: body },
    });

    await sendEmail({
      to: payment.membership.user.email,
      subject: "Your NAHCA membership is active",
      body,
    });

    // Internal notification — best-effort. A hiccup here (bad address, Brevo
    // blip) shouldn't fail the member's own activation/receipt, which has
    // already succeeded by this point.
    const adminEmail = process.env.ADMIN_NOTIFICATION_EMAIL;
    if (adminEmail) {
      try {
        const adminBody = buildMembershipAdminNotificationBody({
          memberName: payment.membership.user.name,
          memberEmail: payment.membership.user.email,
          tierLabel: plan?.name ?? TIER_LABELS[payment.membership.type],
          amountCents: payment.amountCents,
          paymentRef: stripeRef,
          startDate,
          endDate,
        });

        await sendEmail({
          to: adminEmail,
          subject: `New membership purchase — ${payment.membership.user.name}`,
          body: adminBody,
        });
      } catch (err) {
        console.error("Failed to send admin membership-purchase notification:", err);
      }
    }

    // Members list sync — everyone EXCEPT an institutional sponsor, who
    // is a billing/admin contact rather than a chaplaincy member (see the
    // groupId convention below). Sponsored students get synced separately
    // from POST /institutions/claim or /redeem, since they never reach
    // activatePayment at all.
    if (payment.membership.type !== "institutional") {
      await syncMemberToBrevo(payment.membership.user.email, payment.membership.user.name);
    }

    // Institutional-only: this is always the institution's own payment —
    // sponsored students never carry a Payment/go through activatePayment,
    // they're activated directly by POST /institutions/claim or /redeem.
    if (payment.membership.type === "institutional") {
      const seatCount = payment.membership.studentCount ?? 0;

      const sponsorship = await prisma.institutionSponsorship.upsert({
        where: { userId: payment.membership.userId },
        update: { seatCount, stripeSubscriptionId, startDate, endDate },
        create: {
          userId: payment.membership.userId,
          seatCount,
          stripeSubscriptionId,
          startDate,
          endDate,
        },
      });

      if (seatCount > 0) {
        const codes = await createCodeBatch(sponsorship.id, seatCount);

        const codesBody = buildInstitutionCodesEmailBody({
          institutionName: payment.membership.user.name,
          seatCount,
          codes,
          startDate,
          endDate,
          isRenewal: false,
        });

        await sendEmail({
          to: payment.membership.user.email,
          subject: "Your NAHCA institutional sponsorship — claim codes",
          body: codesBody,
        });
      }
    }
  }

  // Either a guest registration (name/email filled in directly) or a paid
  // registration from an existing member (name/email resolved from their
  // account instead — see routes/eventRegistrations.ts's POST /quick-join).
  // Free registrations skip Stripe/this function entirely either way.
  if (payment.eventRegistration) {
    const registration = payment.eventRegistration;
    const recipientName = registration.name ?? registration.user?.name ?? "there";
    const recipientEmail = registration.email ?? registration.user?.email ?? null;

    await prisma.eventRegistration.update({
      where: { id: registration.id },
      data: { status: "active" },
    });

    // On the Brevo attendees list as soon as the registration is confirmed.
    if (recipientEmail) await syncEventAttendeeToBrevo(recipientEmail, recipientName);

    const eventInfo = await findEventDetailsByCode(registration.eventCode);
    if (eventInfo && recipientEmail) {
      const email = buildEventRegistrationEmail({
        attendeeName: recipientName,
        type: eventInfo.type,
        title: eventInfo.title,
        date: eventInfo.date,
        time: eventInfo.time,
        endTime: eventInfo.endTime,
        timezone: eventInfo.timezone,
        pageUrl: eventPageUrl(eventInfo.type, eventInfo.id),
        joinLink: eventInfo.joinLink,
        description: eventInfo.description,
        calendarUid: `${eventInfo.type}-${eventInfo.id}`,
      });

      await prisma.receipt.create({ data: { paymentId: payment.id, emailBody: email.body } });

      await sendEmail({
        to: recipientEmail,
        subject: email.subject,
        body: email.body,
        html: email.html,
        attachments: email.attachments,
      });

      await sendAdminNotification(
        `New event registration — ${eventInfo.title}`,
        [
          `${recipientName} (${recipientEmail}) registered for "${eventInfo.title}".`,
          `Amount paid: $${(payment.amountCents / 100).toFixed(2)}`,
        ].join("\n")
      );
    }
  }

  // Store purchase — always an existing account (no guest checkout for
  // digital goods, unlike Donations/Events), so buyer is always resolvable.
  if (payment.productOrder) {
    await prisma.productOrder.update({
      where: { id: payment.productOrder.id },
      data: { status: "active" },
    });

    const body = buildProductOrderReceiptBody({
      buyerName: payment.productOrder.buyer.name,
      productTitle: payment.productOrder.product.title,
      amountCents: payment.amountCents,
      paymentRef: stripeRef,
      date: new Date(),
    });

    await prisma.receipt.create({ data: { paymentId: payment.id, emailBody: body } });

    await sendEmail({
      to: payment.productOrder.buyer.email,
      subject: `Your purchase — ${payment.productOrder.product.title}`,
      body,
    });

    await sendAdminNotification(
      `New store purchase — ${payment.productOrder.product.title}`,
      `${payment.productOrder.buyer.name} (${payment.productOrder.buyer.email}) purchased "${payment.productOrder.product.title}" for $${(payment.amountCents / 100).toFixed(2)}.`
    );
  }

  return payment;
}
