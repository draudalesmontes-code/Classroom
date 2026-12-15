import "server-only";

import { createClient } from "./supabase/server";

export type Teacher = {
  id: string;
  name: string;
  email: string;
};

export type TeacherSession = { ok: true; teacher: Teacher } | { ok: false; reason: "signed-out" };

export async function teacherContext(): Promise<TeacherSession> {
  const supabase = await createClient();
  if (!supabase) return { ok: false, reason: "signed-out" };
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return { ok: false, reason: "signed-out" };
  const metadataName = data.user.user_metadata?.name;
  const name = typeof metadataName === "string" && metadataName.trim() ? metadataName.trim() : data.user.email || "Teacher";
  return { ok: true, teacher: { id: data.user.id, name, email: data.user.email ?? "" } };
}

export function sessionMessage(): string {
  return "Sign in to use Homeroom.";
}
