import "server-only";

import { headers } from "next/headers";
import { getIdentity } from "../../cursor/identity.js";

export type Teacher = {
  id: string;
  name: string;
  stage: "production" | "preview";
};

export type TeacherSession =
  | { ok: true; teacher: Teacher }
  | { ok: false; reason: "signed-out" | "not-a-teacher" };

type IdentityShape = {
  verified: boolean;
  kind?: string;
  sub?: string;
  name?: string;
  stage?: string;
};

export async function teacherContext(): Promise<TeacherSession> {
  const identity = (await getIdentity(await headers())) as IdentityShape;
  if (!identity.verified) return { ok: false, reason: "signed-out" };
  if (identity.kind !== "person" || !identity.sub) return { ok: false, reason: "not-a-teacher" };
  const stage = identity.stage === "preview" ? "preview" : "production";
  return {
    ok: true,
    teacher: {
      id: stage === "preview" ? `preview:${identity.sub}` : identity.sub,
      name: identity.name?.trim() || "Teacher",
      stage,
    },
  };
}

export function sessionMessage(session: { ok: false; reason: "signed-out" | "not-a-teacher" }): string {
  if (session.reason === "not-a-teacher") return "Homeroom is for a signed-in teacher.";
  return "Sign in to use Homeroom.";
}
