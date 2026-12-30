import { Container } from "@/components/Container";
import { EventBanner } from "@/components/EventBanner";
import { Button } from "@/components/Button";
import { MeetingList } from "@/components/MeetingList";

export default function MembersOnlyPage() {
  return (
    <>
      <EventBanner title="NAHCA Members-Only Meetings" image="/events/mysore-green-hotel.jpg" />

      <section className="bg-white">
        <Container>
          <div className="py-16">
            <h2 className="font-heading text-2xl font-medium italic text-heading">
              Birds of a Feather, Let&apos;s Flock Together!
            </h2>

            <p className="mt-6 text-black">
              Calling our NAHCA members! Every month, we&apos;re gathering for exclusive,
              members-only meetups where the heartfelt and the practical synchronize.
            </p>

            <p className="mt-4 text-black">In this inviting virtual space, you will:</p>
            <ul className="mt-3 flex flex-col gap-2 text-black">
              <li>
                Find genuine camaraderie, encouragement, and creative ideas for challenges you
                may be facing
              </li>
              <li>Recharge your energy to keep doing the soul-tending work you do</li>
            </ul>

            <p className="mt-4 text-black">
              Bring your lunch, bring your favorite brew—chai, coffee, kombucha—it&apos;s your
              vibe! For this hour, let&apos;s laugh, learn, strategize, and uplift one another in
              a sacred circle informed by Hindu chaplaincy. Together, we will strengthen our
              community and our calling—one meeting at a time.
            </p>

            <h3 className="mt-10 font-heading text-xl font-medium text-heading">
              Upcoming Meetings
            </h3>
            <div className="mt-5">
              <MeetingList page="members-only" />
            </div>

            <p className="mt-4 text-black">
              The gatherings will be convened by Sanjay Mathur, Bindu Gupta, and Bindu Lanka,
              NAHCA Membership Committee.
            </p>
            <p className="mt-4 text-black">
              When you register, you will receive a confirmation email from NAHCA with the Zoom
              link. Save that Zoom link in your calendar for easy access.
            </p>

            <div className="mt-6 flex flex-wrap gap-3">
              <Button href="mailto:NAHCA108@gmail.com">Register Here</Button>
              <Button href="/membership" variant="outline">
                Join or Renew Membership
              </Button>
            </div>

            <h3 className="mt-10 font-heading text-xl font-medium text-heading">
              Registration Details
            </h3>
            <div className="mt-4">
              <h4 className="font-semibold text-heading">NAHCA Members</h4>
              <p className="mt-2 text-black">
                Free access. Email{" "}
                <a
                  href="mailto:NAHCA108@gmail.com"
                  className="font-semibold text-heading hover:text-heading/70"
                >
                  NAHCA108@gmail.com
                </a>{" "}
                with the subject line &ldquo;2025 NAHCA Meets&rdquo; to request the password.
                This password will change for Fall 2026.
              </p>
            </div>

            <p className="mt-10 text-sm text-black">
              For further information and registration, please contact us at{" "}
              <a
                href="mailto:NAHCA108@gmail.com"
                className="font-semibold text-heading hover:text-heading/70"
              >
                NAHCA108@gmail.com
              </a>
              .
            </p>
          </div>
        </Container>
      </section>
    </>
  );
}
