// Pages an event or webinar can also be listed on, picked in the admin form.
// Keep in step with apps/api/src/lib/meetingPages.ts.
export const MEETING_PAGES = [
  { value: "sangha", label: "Sangha Meeting" },
  { value: "members-only", label: "Member Only Meeting" },
] as const;

export type MeetingPage = (typeof MEETING_PAGES)[number]["value"];
