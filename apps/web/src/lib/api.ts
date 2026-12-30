import { fetchJson } from "./fetchJson";

export interface ApiMembership {
  id: number;
  type: "regular" | "student" | "institutional" | "conference";
  status: "active" | "expired" | "pending";
  startDate: string | null;
  endDate: string | null;
  priceCents: number;
  createdAt: string;
  // Institutional only: null on the institution's own membership, set on a
  // sponsored student's — see the same convention noted on the Prisma
  // schema's Membership model.
  groupId: string | null;
  // Set only when groupId is set (a sponsored student) — resolved
  // server-side from the sponsorship record.
  sponsoringInstitutionName: string | null;
}

export interface AdminMembership extends ApiMembership {
  user: { id: number; name: string; email: string; isActive: boolean };
}

export interface PaginatedMemberships {
  memberships: AdminMembership[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AdminDonation {
  id: number;
  donorName: string;
  donorEmail: string;
  amountCents: number;
  purpose: string | null;
  address: string | null;
  // No longer collected on the public donation form — kept only for rows
  // created before that option was removed; shown on the detail page only.
  recurring: boolean;
  stripePaymentId: string | null;
  createdAt: string;
  payment: { status: "pending" | "succeeded" | "failed" | "refunded"; stripeRef: string | null } | null;
}

export interface PaginatedDonations {
  donations: AdminDonation[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ApiPayment {
  id: number;
  type: "membership" | "donation" | "conference" | "endorsement" | "event" | "product";
  amountCents: number;
  status: "pending" | "succeeded" | "failed" | "refunded";
  createdAt: string;
  membership: { type: ApiMembership["type"]; groupId: string | null } | null;
  donation: { purpose: string | null } | null;
  productOrder: { status: "pending" | "active"; product: { id: number; title: string; type: "video" | "file" } } | null;
  // The event or webinar an "event" payment was for.
  event: { title: string; type: "event" | "webinar" } | null;
}

// Mirrors apps/api/src/lib/memberProfile.ts's memberProfileSchema — the
// questionnaire captured on the Regular/Student/Institutional signup form,
// viewable/editable by the member themselves on /portal/profile.
export interface ApiMemberProfileEmployment {
  employerName: string;
  jobTitle: string | null;
  employmentType: "full_time" | "part_time" | "volunteer" | null;
}

export interface ApiMemberProfile {
  preferredPronouns: string | null;
  // Legacy free-text address — only set on rows saved before the address was split.
  mailingAddress: string | null;
  addressStreet: string | null;
  addressState: string | null;
  addressCountry: string | null;
  addressPostalCode: string | null;
  phone: string | null;
  usesWhatsapp: boolean | null;
  whatsappNumber: string | null;
  whatsappContactOk: boolean | null;
  religiousTraditions: string[] | null;
  religiousTraditionOther: string | null;
  primaryRole: "chaplain" | "student" | null;
  primaryRoleSetting: string | null;
  primaryRoleSettingOther: string | null;
  interestedIn: string | null;
  interestedInOther: string | null;
  // Rows from "Places of employment and/or study"; null until a member saves them.
  placesOfEmploymentStudy: { spiritualCareRole?: string; affiliatedOrganizations?: string; studyProgram?: string }[] | null;
  // Single-row answers saved before several rows were allowed.
  spiritualCareRole: string | null;
  affiliatedOrganizations: string | null;
  studyProgram: string | null;
  // Legacy repeating rows — no longer collected, shown read-only for older members.
  employment: ApiMemberProfileEmployment[] | null;
  hearAboutUs: string | null;
  hearAboutUsOther: string | null;
  careContexts: string[] | null;
  boardCertified: boolean | null;
  boardCertifiedOrg: string | null;
  endorsed: boolean | null;
  endorsedBy: string | null;
  orgMemberships: string[] | null;
  orgMembershipOther: string | null;
}

export interface ApiUserWithProfile {
  id: number;
  email: string;
  name: string;
  role: "admin" | "member";
  createdAt: string;
  profile: ApiMemberProfile | null;
}

export interface ApiMembershipPlan {
  id: number;
  type: "regular" | "student" | "institutional" | "conference";
  name: string;
  priceCents: number;
  term: string;
  note: string;
  benefits: string;
  tooltip: string | null;
  minStudents: number | null;
  pricePerStudentCents: number | null;
}

export interface ApiConferenceVideo {
  id: number;
  title: string;
  videoUrl: string | null;
  videoFileUrl: string | null;
  embedCode: string | null;
  thumbnailUrl: string | null;
  year: number | null;
  category: string | null;
}

async function apiFetch<T>(path: string, token: string): Promise<T | null> {
  return fetchJson<T>(`${process.env.API_URL}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
}

async function publicFetch<T>(path: string): Promise<T | null> {
  return fetchJson<T>(`${process.env.API_URL}${path}`, { cache: "no-store" });
}

export async function getMyProfile(token: string): Promise<ApiUserWithProfile | null> {
  const data = await apiFetch<{ user: ApiUserWithProfile }>("/auth/me", token);
  return data?.user ?? null;
}

export async function getMyMemberships(token: string): Promise<ApiMembership[]> {
  const data = await apiFetch<{ memberships: ApiMembership[] }>("/memberships/me", token);
  return data?.memberships ?? [];
}

export async function getAllMemberships(
  token: string,
  opts: { page?: number; pageSize?: number; status?: ApiMembership["status"] } = {}
): Promise<PaginatedMemberships> {
  const page = opts.page ?? 1;
  const pageSize = opts.pageSize ?? 10;
  const statusParam = opts.status ? `&status=${opts.status}` : "";
  const data = await apiFetch<PaginatedMemberships>(
    `/memberships?page=${page}&pageSize=${pageSize}${statusParam}`,
    token
  );
  return data ?? { memberships: [], total: 0, page, pageSize };
}

export interface AdminTransaction {
  id: number;
  createdAt: string;
  category: string;
  service: string;
  name: string | null;
  email: string | null;
  hasAccount: boolean;
  amountCents: number;
  status: "pending" | "succeeded" | "failed" | "refunded";
  couponCode: string | null;
  stripeRef: string | null;
}

export interface PaginatedTransactions {
  transactions: AdminTransaction[];
  total: number;
  page: number;
  pageSize: number;
  succeededCount: number;
  succeededCents: number;
}

export async function getAllTransactions(
  token: string,
  opts: { page?: number; pageSize?: number; q?: string; type?: string; status?: string; from?: string; to?: string } = {}
): Promise<PaginatedTransactions> {
  const page = opts.page ?? 1;
  const pageSize = opts.pageSize ?? 20;
  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  for (const key of ["q", "type", "status", "from", "to"] as const) {
    if (opts[key]) params.set(key, opts[key] as string);
  }
  const data = await apiFetch<PaginatedTransactions>(`/payments?${params}`, token);
  return data ?? { transactions: [], total: 0, page, pageSize, succeededCount: 0, succeededCents: 0 };
}

// One person's registration for one event or webinar — the Event Attendees admin
// page. Everything is already merged: a guest's answers from the form, an account
// holder's from their member profile.
export interface AdminEventAttendee {
  id: number;
  createdAt: string;
  status: "pending" | "active";
  eventCode: string;
  eventTitle: string;
  eventType: "Event" | "Webinar" | null;
  eventDate: string | null;
  eventTime: string | null;
  name: string | null;
  email: string | null;
  attendeeType: "Guest" | "Member" | "General user";
  pronouns: string | null;
  phone: string | null;
  mailingAddress: string | null;
  usesWhatsapp: boolean | null;
  whatsappContactOk: boolean | null;
  religiousTraditions: string[];
  religiousTraditionOther: string | null;
  primaryRole: string | null;
  primaryRoleLabel: string | null;
  employment: { employerName?: string; jobTitle?: string | null; employmentType?: string | null }[];
  hearAboutUs: string | null;
  hearAboutUsOther: string | null;
  amountCents: number | null;
  paymentStatus: "pending" | "succeeded" | "failed" | "refunded" | null;
  couponCode: string | null;
  paymentRef: string | null;
}

export interface PaginatedEventAttendees {
  attendees: AdminEventAttendee[];
  total: number;
  page: number;
  pageSize: number;
}

export interface EventAttendeeFilterOption {
  code: string;
  title: string;
  type: "Event" | "Webinar";
  date: string | null;
}

export async function getEventAttendees(
  token: string,
  opts: { page?: number; pageSize?: number; q?: string; eventCode?: string; status?: string; type?: string } = {}
): Promise<PaginatedEventAttendees> {
  const page = opts.page ?? 1;
  const pageSize = opts.pageSize ?? 20;
  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  for (const key of ["q", "eventCode", "status", "type"] as const) {
    if (opts[key]) params.set(key, opts[key] as string);
  }
  const data = await apiFetch<PaginatedEventAttendees>(`/event-attendees?${params}`, token);
  return data ?? { attendees: [], total: 0, page, pageSize };
}

export async function getEventAttendeeFilterOptions(token: string): Promise<EventAttendeeFilterOption[]> {
  const data = await apiFetch<{ events: EventAttendeeFilterOption[] }>("/event-attendees/events", token);
  return data?.events ?? [];
}

export async function getEventAttendee(id: number, token: string): Promise<AdminEventAttendee | null> {
  const data = await apiFetch<{ attendee: AdminEventAttendee }>(`/event-attendees/${id}`, token);
  return data?.attendee ?? null;
}

export async function getAllDonations(
  token: string,
  opts: { page?: number; pageSize?: number; email?: string; from?: string; to?: string } = {}
): Promise<PaginatedDonations> {
  const page = opts.page ?? 1;
  const pageSize = opts.pageSize ?? 10;
  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  if (opts.email) params.set("email", opts.email);
  if (opts.from) params.set("from", opts.from);
  if (opts.to) params.set("to", opts.to);
  const data = await apiFetch<PaginatedDonations>(`/donations?${params}`, token);
  return data ?? { donations: [], total: 0, page, pageSize };
}

export async function getDonation(id: number, token: string): Promise<AdminDonation | null> {
  const data = await apiFetch<{ donation: AdminDonation }>(`/donations/${id}`, token);
  return data?.donation ?? null;
}

// One event/webinar the logged-in user registered for — GET /event-registrations/me.
export interface ApiMyEventRegistration {
  registrationId: number;
  status: "pending" | "active";
  registeredAt: string;
  eventCode: string;
  type: "event" | "webinar";
  id: number;
  title: string;
  // Webinars may have no date.
  date: string | null;
  time: string | null;
  // Webinars only.
  endTime?: string | null;
  timezone?: string | null;
  description: string | null;
  // The webinar's Zoom/YouTube link, or the event's external link — only set once the registration is confirmed.
  link: string | null;
}

// null (not an empty list) when the API call itself fails, so the page can say so
// instead of claiming the user hasn't registered for anything.
export async function getMyEventRegistrations(token: string): Promise<ApiMyEventRegistration[] | null> {
  const data = await apiFetch<{ items: ApiMyEventRegistration[] }>("/event-registrations/me", token);
  return data ? data.items : null;
}

// What this account would pay for an event/webinar (member or non-member fee).
// Null if it can't be looked up, e.g. an expired sign-in.
export async function getMyEventFee(
  token: string,
  eventCode: string
): Promise<{ isMember: boolean; priceCents: number } | null> {
  return apiFetch<{ isMember: boolean; priceCents: number }>(
    `/event-registrations/fee/${encodeURIComponent(eventCode)}`,
    token
  );
}

// Whether the logged-in user already has a confirmed registration for this
// event/webinar (by its event code) — used to swap the Register button for an
// "already joined" message.
export async function hasJoinedEvent(token: string, eventCode: string): Promise<boolean> {
  const registrations = await getMyEventRegistrations(token);
  return (registrations ?? []).some((r) => r.eventCode === eventCode && r.status === "active");
}

export async function getMyPayments(token: string): Promise<ApiPayment[]> {
  const data = await apiFetch<{ payments: ApiPayment[] }>("/payments/me", token);
  return data?.payments ?? [];
}

export async function getMembershipPlans(): Promise<ApiMembershipPlan[]> {
  const data = await publicFetch<{ plans: ApiMembershipPlan[] }>("/membership-plans");
  return data?.plans ?? [];
}

export interface ApiProgrammeCoupon {
  code: string;
  eventCode: string;
  eventTitle: string;
  type: "event" | "webinar";
  // The Event/Webinar's own id — used to link the reminder straight to its
  // detail page rather than the guest join form (see portal/page.tsx).
  id: number;
}

// Every currently-usable coupon scoped to a specific Event/Webinar —
// powers the portal dashboard's Reminders section, for both general and
// sponsored members (see GET /coupons/programmes).
export async function getProgrammeCoupons(token: string): Promise<ApiProgrammeCoupon[]> {
  const data = await apiFetch<{ items: ApiProgrammeCoupon[] }>("/coupons/programmes", token);
  return data?.items ?? [];
}

export async function getMemberConferenceVideos(token: string): Promise<ApiConferenceVideo[]> {
  const data = await apiFetch<{ items: ApiConferenceVideo[] }>("/conference-videos", token);
  return data?.items ?? [];
}
