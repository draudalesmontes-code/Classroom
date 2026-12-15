import { sendMagicLink, signInWithPassword } from "./actions";

const messages: Record<string, string> = {
  config: "Homeroom is not connected to Supabase yet. Add the project URL and anon key, then restart.",
  credentials: "That email and password didn't match an invited account.",
  link: "That sign-in link has expired or was already used. Ask for a new one.",
  wait: "Wait a minute, then ask for another sign-in link.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; sent?: string }>;
}) {
  const query = await searchParams;
  const error = query.error ? messages[query.error] : null;
  return (
    <section className="panel stack">
      <h1>Sign in</h1>
      <p className="lede">Homeroom is invite-only. There is no public sign-up.</p>
      {error ? (
        <p className="alert" role="alert">
          {error}
        </p>
      ) : null}
      {query.sent ? (
        <p role="status">If this inbox was invited, a sign-in link is on its way. It expires in about an hour.</p>
      ) : null}
      <form className="stack" action={signInWithPassword}>
        <label>
          Email
          <input name="email" type="email" autoComplete="email" required />
        </label>
        <label>
          Password
          <input name="password" type="password" autoComplete="current-password" required />
        </label>
        <button className="button" type="submit">
          Sign in
        </button>
      </form>
      <form className="stack" action={sendMagicLink}>
        <label>
          Email me a sign-in link
          <input name="email" type="email" autoComplete="email" required />
        </label>
        <button className="button secondary" type="submit">
          Email me a sign-in link
        </button>
      </form>
    </section>
  );
}
