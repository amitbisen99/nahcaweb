import { notFound } from "next/navigation";
import Link from "next/link";
import { Container } from "@/components/Container";
import { auth } from "@/auth";
import { getEventInfoByCode } from "@/lib/cms";
import { getMyEventFee, hasJoinedEvent } from "@/lib/api";
import { formatDollars, hasMemberRate } from "@/lib/eventFee";
import { JoinButton } from "@/components/JoinButton";
import { MemberFeeNote } from "@/components/MemberFeeNote";
import { formatDate } from "@/lib/formatDate";
import { hasEnded } from "@/lib/schedule";
import { EventJoinForm } from "./EventJoinForm";

// Webinars get their own wording; Events keep the "held on" clause. Mirrors JoinButton.tsx's confirmationMessage and
// the API's buildEventRegistrationEmail — keep all three in sync.
function confirmationMessage(type: "event" | "webinar", title: string, date: string | null): string {
  if (type === "webinar") {
    return `You successfully registered for the webinar '${title}'.`;
  }
  return `You registered for this event '${title}'${date ? ` held on ${formatDate(date)}` : ""}.`;
}

export default async function EventJoinPage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ status?: string }>;
}) {
  const { code } = await params;
  const { status } = await searchParams;
  const eventInfo = await getEventInfoByCode(code);
  if (!eventInfo) notFound();

  const session = await auth();
  const alreadyJoined = session?.apiToken ? await hasJoinedEvent(session.apiToken, code) : false;
  const viewerFee = session?.apiToken ? await getMyEventFee(session.apiToken, code) : null;
  const memberRate = hasMemberRate(eventInfo.priceCents, eventInfo.memberPriceCents);

  const backHref = eventInfo.type === "webinar" ? "/events/webinars" : "/events";
  const backLabel = eventInfo.type === "webinar" ? "All Webinars" : "All Events";

  return (
    <div className="bg-white">
      <Container>
        <div className="py-16">
          <Link href={backHref} className="text-sm font-semibold text-brand hover:text-brand-dark">
            ← {backLabel}
          </Link>

          <h1 className="mt-6 font-heading text-3xl font-medium text-heading">{eventInfo.title}</h1>

          {alreadyJoined && status !== "success" ? (
            <p className="mt-6 max-w-xl rounded-lg border border-forest/30 bg-forest/5 px-4 py-3 text-sm font-medium text-forest">
              You have already joined this {eventInfo.type}.
            </p>
          ) : status === "success" ? (
            <p className="mt-6 max-w-xl rounded-lg border border-forest/30 bg-forest/5 px-4 py-3 text-sm font-medium text-forest">
              {confirmationMessage(eventInfo.type, eventInfo.title, eventInfo.date)}
            </p>
          ) : hasEnded(eventInfo) ? (
            <p className="mt-6 text-sm font-medium text-black">This {eventInfo.type} has already taken place.</p>
          ) : (
            <>
              {status === "cancelled" && (
                <p className="mt-6 text-sm text-red-600">
                  Your payment was cancelled — you have not been registered. You can try again below.
                </p>
              )}
              {(!session?.apiToken || memberRate) && (
                <div className="mt-6">
                  <MemberFeeNote isMember={viewerFee?.isMember ?? null} returnTo={`/events/join/${code}`} onFormPage />
                </div>
              )}
              {viewerFee?.isMember ? (
                // Current members register in one click, at the member fee.
                <div className="mt-6 flex flex-col items-start gap-3">
                  <p className="text-sm text-black">
                    Registering as <span className="font-semibold text-heading">{session?.user?.email}</span> — your fee:{" "}
                    <span className="font-semibold text-heading">
                      {viewerFee.priceCents === 0 ? "Free" : formatDollars(viewerFee.priceCents)}
                    </span>
                  </p>
                  <JoinButton
                    eventCode={code}
                    eventTitle={eventInfo.title}
                    eventDate={eventInfo.date}
                    priceCents={viewerFee.priceCents}
                    isLoggedIn
                    isMember
                    type={eventInfo.type}
                  />
                </div>
              ) : (
                <EventJoinForm
                  eventCode={code}
                  eventTitle={eventInfo.title}
                  basePriceCents={viewerFee ? viewerFee.priceCents : eventInfo.priceCents}
                  account={
                    viewerFee && session?.user?.email
                      ? { name: session.user.name ?? "", email: session.user.email }
                      : undefined
                  }
                />
              )}
            </>
          )}
        </div>
      </Container>
    </div>
  );
}
