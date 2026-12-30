// Event and webinar fees, in cents. `priceCents` is the non-member fee and
// `memberPriceCents` the member fee (null = members pay the same). The API
// decides what is actually charged; this is only for display.

export function formatDollars(cents: number): string {
  return `$${cents % 100 === 0 ? cents / 100 : (cents / 100).toFixed(2)}`;
}

const feeLabel = (cents: number) => (cents === 0 ? "Free" : formatDollars(cents));

export function hasMemberRate(priceCents: number | null, memberPriceCents: number | null): boolean {
  return memberPriceCents !== null && memberPriceCents < (priceCents ?? 0);
}

// The fee line on an event/webinar page. Null when no fee was ever set.
export function feeSummary(priceCents: number | null, memberPriceCents: number | null): string | null {
  if (hasMemberRate(priceCents, memberPriceCents)) {
    return `Members: ${feeLabel(memberPriceCents as number)} · Non-members: ${feeLabel(priceCents as number)}`;
  }
  return priceCents === null ? null : feeLabel(priceCents);
}
