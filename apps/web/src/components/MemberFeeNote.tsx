import Link from "next/link";

// Above registration: a sign-in hint for every signed-out visitor, and the fee
// that applies wherever a member fee lower than the non-member fee exists.
export function MemberFeeNote({
  isMember,
  returnTo,
  onFormPage = false,
}: {
  // Null when the visitor isn't signed in.
  isMember: boolean | null;
  // The page to come back to after signing in.
  returnTo: string;
  // The registration page, where the form is already on screen.
  onFormPage?: boolean;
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
      Already a NAHCA member?{" "}
      <Link href={`/login?next=${encodeURIComponent(returnTo)}`} className={linkClass}>
        Sign in
      </Link>{" "}
      to skip the form. If not, no problem. {onFormPage ? "Just fill out the form below." : "Just click Register and fill it out."}
    </p>
  );
}
