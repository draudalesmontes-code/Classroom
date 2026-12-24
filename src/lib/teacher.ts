import "server-only";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { isUserAllowed } from "./auth/allowlist";
import { createClient } from "./supabase/server";

export type Teacher = {
  id: string;
  name: string;
  email: string;
};

export type TeacherSession = { ok: true; teacher: Teacher } | { ok: false; reason: "signed-out" };

/**
 * Resolve the signed-in, invited teacher.
 *
 * Defense in depth behind the proxy middleware: an authenticated user who is not on the
 * allowlist is treated as signed out. Server Components cannot reliably clear cookies, so we do
 * not call signOut() here; instead page requests are redirected to /login?error=not-invited, and
 * the middleware signs the user out (clearing cookies) on that /login request. API routes get the
 * plain signed-out result so they can answer with their own JSON status.
 */
export async function teacherContext(): Promise<TeacherSession> {
  const supabase = await createClient();
  if (!supabase) return { ok: false, reason: "signed-out" };
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return { ok: false, reason: "signed-out" };
  if (!isUserAllowed(data.user)) {
    const path = (await headers()).get("x-homeroom-path") ?? "";
    const onAuthPage = path === "/login" || path.startsWith("/auth/");
    if (!path.startsWith("/api/") && !onAuthPage) redirect("/login?error=not-invited");
    return { ok: false, reason: "signed-out" };
  }
  const metadataName = data.user.user_metadata?.name;
  const name = typeof metadataName === "string" && metadataName.trim() ? metadataName.trim() : data.user.email || "Teacher";
  return { ok: true, teacher: { id: data.user.id, name, email: data.user.email ?? "" } };
}

export function sessionMessage(): string {
  return "Sign in to use Homeroom.";
}
