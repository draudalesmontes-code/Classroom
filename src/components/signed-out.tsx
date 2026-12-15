import Link from "next/link";

export function SignedOut() {
  return (
    <section className="panel">
      <h1>Sign in to open Homeroom</h1>
      <p>Homeroom is an invite-only tool for teachers.</p>
      <p>
        <Link className="button" href="/login">
          Sign in
        </Link>
      </p>
    </section>
  );
}
