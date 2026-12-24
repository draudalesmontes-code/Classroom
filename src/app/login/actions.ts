"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { resolveSiteUrl, safeRelativePath } from "@/lib/auth/allowlist";
import { createClient } from "@/lib/supabase/server";


/** Pinned SITE_URL in production; localhost request origin only in local development. */
async function siteUrl(): Promise<string | null> {
  try {
    return resolveSiteUrl({ requestOrigin: (await headers()).get("origin") });
  } catch {
    return null;
  }
}

function confirmUrl(base: string, next: string): string {
  return next === "/" ? `${base}/auth/confirm` : `${base}/auth/confirm?next=${encodeURIComponent(next)}`;
}

export async function signInWithPassword(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const supabase = await createClient();
  if (!supabase) redirect("/login?error=config");
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) redirect("/login?error=credentials");
  redirect("/");
}

export async function signInWithGoogle(formData: FormData) {
  const supabase = await createClient();
  if (!supabase) redirect("/login?error=config");
  const base = await siteUrl();
  if (!base) redirect("/login?error=config");
  const next = safeRelativePath(String(formData.get("next") ?? ""));
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: confirmUrl(base, next),
      queryParams: { prompt: "select_account" },
    },
  });
  if (error || !data?.url) redirect("/login?error=oauth");
  redirect(data.url);
}

export async function sendMagicLink(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  const supabase = await createClient();
  if (!supabase) redirect("/login?error=config");
  const base = await siteUrl();
  if (!base) redirect("/login?error=config");
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: false,
      emailRedirectTo: `${base}/auth/confirm`,
    },
  });
  if (error && /rate|too many/i.test(error.message)) redirect("/login?error=wait");
  redirect("/login?sent=1");
}

export async function setPassword(formData: FormData) {
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  if (password.length < 12 || password !== confirm) redirect("/settings?error=password");
  const supabase = await createClient();
  if (!supabase) redirect("/login?error=config");
  const { error } = await supabase.auth.updateUser({ password });
  if (error) redirect("/settings?error=password");
  redirect("/settings?saved=1");
}

export async function signOut() {
  const supabase = await createClient();
  if (supabase) await supabase.auth.signOut();
  redirect("/login");
}
