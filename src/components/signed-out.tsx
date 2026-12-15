export function SignedOut({ reason }: { reason: "signed-out" | "not-a-teacher" }) {
  return (
    <section className="panel">
      <h1>Sign in to open Homeroom</h1>
      <p>
        {reason === "not-a-teacher"
          ? "Homeroom is for a signed-in teacher."
          : "Use your Grok Bot sign-in. Homeroom is a private teacher app."}
      </p>
    </section>
  );
}
