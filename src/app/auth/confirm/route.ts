import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { isUserAllowed, safeRelativePath } from "@/lib/auth/allowlist";
import { createClient } from "@/lib/supabase/server";

const OTP_TYPES: ReadonlySet<string> = new Set(["signup", "invite", "magiclink", "recovery", "email_change", "email"]);

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type");
  const next = safeRelativePath(url.searchParams.get("next"));
  const supabase = await createClient();
  if (!supabase) return NextResponse.redirect(new URL("/login?error=config", url.origin));

  if (url.searchParams.get("error")) {
    // Provider or Supabase reported a failure (e.g. user cancelled Google consent).
    return NextResponse.redirect(new URL("/login?error=oauth", url.origin));
  }

  if (code) {
    // PKCE flow: Google OAuth (and PKCE magic links) come back with ?code=.
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) return NextResponse.redirect(new URL("/login?error=link", url.origin));
  } else if (tokenHash && type && OTP_TYPES.has(type)) {
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: type as EmailOtpType });
    if (error) return NextResponse.redirect(new URL("/login?error=link", url.origin));
  } else {
    return NextResponse.redirect(new URL("/login?error=link", url.origin));
  }

  const { data, error: userError } = await supabase.auth.getUser();
  if (userError || !data.user) {
    await supabase.auth.signOut();
    return NextResponse.redirect(new URL("/login?error=link", url.origin));
  }
  if (!isUserAllowed(data.user)) {
    // Route handlers can write cookies, so the cleared session cookies land on this redirect.
    await supabase.auth.signOut();
    return NextResponse.redirect(new URL("/login?error=not-invited", url.origin));
  }

  const destination = type === "invite" || type === "recovery" ? "/settings?welcome=1" : next;
  return NextResponse.redirect(new URL(destination, url.origin));
}
