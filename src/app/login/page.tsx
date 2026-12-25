import { sendMagicLink, signInWithGoogle, signInWithPassword } from "./actions";

const messages: Record<string, string> = {
  config: "Homeroom is not connected to sign-in yet. Check the Supabase and SITE_URL settings, then try again.",
  credentials: "That email and password didn't match an invited account.",
  link: "That sign-in link has expired or was already used. Ask for a new one.",
  oauth: "Google sign-in didn't finish. Try Continue with Google again.",
  "not-invited":
    "This account isn't on the Homeroom invite list yet. Try another Google account or contact your workspace admin.",
  wait: "Email sign-in links are limited to 2 per hour. Use Continue with Google instead, or wait a while and try again.",
};

function GoogleMark() {
  return (
    <svg className="google-mark" width="20" height="20" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path fill="#4285F4" d="M45.1 24.5c0-1.6-.1-3.1-.4-4.5H24v8.5h11.8c-.5 2.8-2 5.1-4.4 6.7v5.5h7.1c4.2-3.8 6.6-9.5 6.6-16.2z" />
      <path fill="#34A853" d="M24 46c6 0 11-2 14.6-5.3l-7.1-5.5c-2 1.3-4.5 2.1-7.5 2.1-5.8 0-10.6-3.9-12.4-9.1H4.3v5.7C7.9 41.1 15.4 46 24 46z" />
      <path fill="#FBBC05" d="M11.6 28.2c-.4-1.3-.7-2.7-.7-4.2s.3-2.9.7-4.2v-5.7H4.3C2.8 17.1 2 20.4 2 24s.8 6.9 2.3 9.9l7.3-5.7z" />
      <path fill="#EA4335" d="M24 10.7c3.3 0 6.2 1.1 8.5 3.3l6.3-6.3C35 4.1 30 2 24 2 15.4 2 7.9 6.9 4.3 14.1l7.3 5.7c1.8-5.2 6.6-9.1 12.4-9.1z" />
    </svg>
  );
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; sent?: string; next?: string }>;
}) {
  const query = await searchParams;
  const error = query.error ? messages[query.error] : null;
  const openFallback = Boolean(query.sent) || query.error === "credentials" || query.error === "wait";
  return (
    <div className="login-shell">
      <section className="panel stack login-panel">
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

        <form action={signInWithGoogle}>
          {query.next ? <input type="hidden" name="next" value={query.next} /> : null}
          <button className="button google-button" type="submit">
            <span className="google-mark-wrap">
              <GoogleMark />
            </span>
            Continue with Google
          </button>
        </form>

        <details className="login-fallback" open={openFallback}>
          <summary>Or sign in with email</summary>
          <div className="stack login-fallback-body">
            <form className="stack" action={signInWithPassword}>
              <label>
                Email
                <input name="email" type="email" autoComplete="email" required />
              </label>
              <label>
                Password
                <input name="password" type="password" autoComplete="current-password" required />
              </label>
              <button className="button secondary" type="submit">
                Sign in with password
              </button>
            </form>
            <form className="stack" action={sendMagicLink}>
              <label>
                Email me a sign-in link
                <input name="email" type="email" autoComplete="email" required />
              </label>
              <button className="button ghost" type="submit">
                Email me a sign-in link
              </button>
              <p className="login-hint">Email links are limited to 2 per hour. Continue with Google is faster.</p>
            </form>
          </div>
        </details>
      </section>
    </div>
  );
}
