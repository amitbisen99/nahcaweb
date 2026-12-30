import { prisma } from "../prisma";

// Events and webinars have two fees: `priceCents` is the non-member fee and
// `memberPriceCents` the member fee (null = members pay the non-member fee).

// Whether this account pays the member fee: any membership (bought, sponsored
// by an institution, or the institution's own) that is active and not past its
// end date. The end date is checked too because the sweep that marks a
// membership expired only runs once a day.
export async function hasCurrentMembership(userId: number): Promise<boolean> {
  const membership = await prisma.membership.findFirst({
    where: { userId, status: "active", OR: [{ endDate: null }, { endDate: { gte: new Date() } }] },
    select: { id: true },
  });
  return membership !== null;
}

export function eventFeeCents(
  fees: { priceCents: number | null; memberPriceCents: number | null },
  isMember: boolean
): number {
  if (isMember && fees.memberPriceCents !== null) return fees.memberPriceCents;
  return fees.priceCents ?? 0;
}

// Why the two fees can't be saved together, or null when they can.
export function feeProblem(fees: { priceCents?: number | null; memberPriceCents?: number | null }): string | null {
  if (fees.memberPriceCents != null && fees.memberPriceCents > (fees.priceCents ?? 0)) {
    return "The member event fee can't be higher than the non-member event fee.";
  }
  return null;
}
