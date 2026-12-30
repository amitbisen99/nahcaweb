import { fetchJson } from "@/lib/fetchJson";
import { upcomingOnly } from "@/lib/schedule";

export interface CmsSpeaker {
  name: string;
  title?: string | null;
  photoUrl?: string | null;
}

export interface CmsEvent {
  id: number;
  eventCode: string;
  title: string;
  date: string;
  time: string | null;
  description: string | null;
  registrationLink: string | null;
  // Non-member fee in cents (null/0 = free) and member fee — see lib/eventFee.ts.
  priceCents: number | null;
  memberPriceCents: number | null;
  featuredImageUrl?: string | null;
  speakers?: CmsSpeaker[] | null;
  pages?: string[] | null;
  // False only for drafts, which the API sends to signed-in admins.
  published: boolean;
  access: "open" | "members_only";
}

// Events have the same per-visitor visibility as Webinars (open vs
// members_only), so this must never go through the shared page/data cache —
// pass the visitor's session token through and always fetch fresh.
export async function getUpcomingEvents(limit = 3, token?: string): Promise<CmsEvent[]> {
  const data = await fetchJson<{ items: CmsEvent[] }>(`${process.env.NEXT_PUBLIC_API_URL}/events`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    cache: "no-store",
  });
  return upcomingOnly(data?.items ?? []).slice(0, limit);
}

export async function getEvent(id: string, token?: string): Promise<CmsEvent | null> {
  const data = await fetchJson<{ item: CmsEvent }>(`${process.env.NEXT_PUBLIC_API_URL}/events/${id}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    cache: "no-store",
  });
  return data?.item ?? null;
}

export interface CmsWebinar {
  id: number;
  eventCode: string;
  title: string;
  description: string | null;
  // Optional — set by the admin; also what the 3-day reminder email counts back from.
  date: string | null;
  time: string | null;
  endTime: string | null;
  timezone: string | null;
  zoomOrYoutubeLink: string | null;
  // Non-member fee in cents (null/0 = free) and member fee — see lib/eventFee.ts.
  priceCents: number | null;
  memberPriceCents: number | null;
  speakerInfo: string | null;
  speakers?: CmsSpeaker[] | null;
  featuredImageUrl: string | null;
  pages?: string[] | null;
  published: boolean;
  access: "open" | "members_only";
}

// The API itself decides visibility based on the token (anonymous -> "open"
// only, any logged-in account -> "open" + "members_only") — pass the
// visitor's session token through so members actually see members-only
// webinars on the public site, not just anonymous ones. This response is
// now per-visitor, so it must never go through the shared page/data cache
// (cache: "no-store") — caching it would risk leaking one member's
// members-only view to a different, unauthenticated visitor.
export async function getUpcomingWebinars(token?: string): Promise<CmsWebinar[]> {
  const data = await fetchJson<{ items: CmsWebinar[] }>(`${process.env.NEXT_PUBLIC_API_URL}/webinars`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    cache: "no-store",
  });
  return upcomingOnly(data?.items ?? []);
}

export interface CmsBoardMember {
  id: number;
  name: string;
  role: string | null;
  bio: string | null;
  photoUrl: string | null;
  order: number;
}

export async function getBoardMembers(): Promise<CmsBoardMember[]> {
  const data = await fetchJson<{ items: CmsBoardMember[] }>(`${process.env.NEXT_PUBLIC_API_URL}/board`, {
    next: { revalidate: 60 },
  });
  return data?.items ?? [];
}

export interface CmsPartner {
  id: number;
  name: string;
  url: string;
  logoUrl: string | null;
  order: number;
}

export async function getPartners(): Promise<CmsPartner[]> {
  const data = await fetchJson<{ items: CmsPartner[] }>(`${process.env.NEXT_PUBLIC_API_URL}/partners`, {
    next: { revalidate: 60 },
  });
  return data?.items ?? [];
}

export interface CmsResource {
  id: number;
  title: string;
  // Rich text (HTML), written in the admin's editor.
  description: string | null;
  fileUrl: string | null;
  websiteUrl: string | null;
  podcastUrl: string | null;
  videoUrl: string | null;
  embedCode: string | null;
  // Set on newsletters — the issue's date.
  publishedDate: string | null;
  // Library sections it appears in (see RESOURCE_SECTIONS) and the
  // "Resources for ..." pages it appears on (see RESOURCE_PAGES).
  tags: string[];
  pages: string[];
  createdAt: string;
}

// Published resources, newest first — everything, or just those carrying one
// `tag` (a Resource Library section) or placed on one `page` ("Resources for ...").
export async function getResources(filter: { tag?: string; page?: string } = {}): Promise<CmsResource[]> {
  const params = new URLSearchParams();
  if (filter.tag) params.set("tag", filter.tag);
  if (filter.page) params.set("page", filter.page);
  const query = params.size ? `?${params}` : "";
  const data = await fetchJson<{ items: CmsResource[] }>(`${process.env.API_URL}/resources${query}`, {
    cache: "no-store",
  });
  return data?.items ?? [];
}

export async function getResource(id: number): Promise<CmsResource | null> {
  const data = await fetchJson<{ item: CmsResource }>(`${process.env.API_URL}/resources/${id}`, {
    cache: "no-store",
    silentStatuses: [404],
  });
  return data?.item ?? null;
}

export interface CmsEventInfo {
  type: "event" | "webinar";
  title: string;
  date: string | null;
  time: string | null;
  endTime: string | null;
  timezone: string | null;
  priceCents: number | null;
  memberPriceCents: number | null;
  published: boolean;
}

// Resolves an Event/Webinar eventCode into just what the join page/form
// need — used by events/join/[code], not the admin or detail pages (which
// already have the full record via getEvent/getOpenWebinar).
export async function getEventInfoByCode(code: string): Promise<CmsEventInfo | null> {
  const data = await fetchJson<{ item: CmsEventInfo }>(
    `${process.env.NEXT_PUBLIC_API_URL}/event-registrations/by-code/${code}`,
    { cache: "no-store" }
  );
  return data?.item ?? null;
}

export async function getOpenWebinar(id: string, token?: string): Promise<CmsWebinar | null> {
  const data = await fetchJson<{ item: CmsWebinar }>(`${process.env.NEXT_PUBLIC_API_URL}/webinars/${id}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    cache: "no-store",
  });
  return data?.item ?? null;
}
