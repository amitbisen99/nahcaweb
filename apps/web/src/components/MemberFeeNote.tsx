import Link from "next/link";

// Shown wherever a member fee lower than the non-member fee exists.
export function MemberFeeNote({
  isMember,
  returnTo,
}: {
  // Null when the visitor isn't signed in.
  isMember: boolean | null;
  // The page to come back to after signing in.
  returnTo: string;
}) {
  const linkClass = "font-semibold text-brand underline hover:text-brand-dark";

  if (isMember) {
    return <p className="text-sm font-medium text-forest">You&apos;ll be charged the member fee.</p>;
  }
  if (isMember === false) {
    return (
      <p className="text-sm text-black">
        The member fee is for current NAHCA members.{" "}
        <Link href="/membership" className={linkClass}>
          Become a member
        </Link>
      </p>
    );
  }
  return (
    <p className="text-sm text-black">
      NAHCA members:{" "}
      <Link href={`/login?next=${encodeURIComponent(returnTo)}`} className={linkClass}>
        sign in
      </Link>{" "}
      to get the member fee.
    </p>
  );
}
