import Link from "next/link";
import { auth } from "@/auth";
import { getMyEventFee, getMyEventRegistrations } from "@/lib/api";
import { getUpcomingEvents, getUpcomingWebinars } from "@/lib/cms";
import { formatDate } from "@/lib/formatDate";
import type { MeetingPage } from "@/lib/meetingPages";
import { startsAt, timeLabel } from "@/lib/schedule";
import { JoinButton } from "./JoinButton";

// The upcoming events and webinars ticked for this page in the admin, soonest
// first. Which ones a visitor sees still follows each one's visibility.
export async function MeetingList({ page }: { page: MeetingPage }) {
  const session = await auth();
  const token = session?.apiToken;

  const [events, webinars] = await Promise.all([getUpcomingEvents(Infinity, token), getUpcomingWebinars(token)]);
  const meetings = [
    ...events.map((item) => ({ ...item, type: "event" as const, href: `/events/${item.id}` })),
    ...webinars.map((item) => ({ ...item, type: "webinar" as const, href: `/events/webinars/${item.id}` })),
  ]
    // Admins are sent drafts too; they don't belong on a public page.
    .filter((item) => item.published && item.pages?.includes(page))
    .sort((a, b) => (startsAt(a) as number) - (startsAt(b) as number));

  if (meetings.length === 0) {
    return <p className="text-black">No upcoming meetings are scheduled yet. Please check back soon.</p>;
  }

  const registrations = token ? await getMyEventRegistrations(token) : null;
  const joined = new Set((registrations ?? []).filter((r) => r.status === "active").map((r) => r.eventCode));
  const fees = await Promise.all(meetings.map((m) => (token ? getMyEventFee(token, m.eventCode) : null)));

  return (
    <ul className="flex max-w-3xl flex-col gap-3">
      {meetings.map((meeting, index) => (
        <li
          key={meeting.eventCode}
          className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-ink/10 px-4 py-3"
        >
          <div className="min-w-0">
            <Link href={meeting.href} className="font-heading font-semibold text-heading hover:text-brand-dark">
              {meeting.title}
            </Link>
            <p className="mt-0.5 text-sm text-black">
              {[formatDate(meeting.date as string), meeting.type === "webinar" ? timeLabel(meeting) : meeting.time]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
          <JoinButton
            eventCode={meeting.eventCode}
            eventTitle={meeting.title}
            eventDate={meeting.date}
            priceCents={fees[index]?.priceCents ?? meeting.priceCents}
            isLoggedIn={Boolean(token)}
            isMember={fees[index]?.isMember ?? null}
            type={meeting.type}
            alreadyJoined={joined.has(meeting.eventCode)}
            label="Register now"
            size="sm"
          />
        </li>
      ))}
    </ul>
  );
}
