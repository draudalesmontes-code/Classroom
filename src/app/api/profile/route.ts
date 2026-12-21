import { NextResponse } from "next/server";
import { z } from "zod";
import { getServices } from "@/lib/container";
import { appErrorToHttpStatus } from "@/lib/domain/result";
import type { TeacherPreferences } from "@/lib/ports/teacher-profile-repository";
import { teacherContext } from "@/lib/teacher";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const updateProfileSchema = z.object({
  styleSample: z
    .object({
      styleSummary: z.string().min(1).max(2000),
      sampleName: z.string().min(1).max(160),
      sampleType: z.enum(["pptx", "pdf"]),
    })
    .nullable()
    .optional(),
  preferences: z
    .object({
      defaultTheme: z.string().optional(),
      defaultClassMinutes: z.number().min(10).max(180).optional(),
      defaultAgeRange: z.string().max(80).optional(),
      defaultDeckKind: z.enum(["deck", "week"]).optional(),
      defaultDayCount: z.number().int().min(1).max(5).optional(),
    })
    .optional(),
});

export async function GET() {
  const session = await teacherContext();
  if (!session.ok) {
    return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Sign in to load your profile." } }, { status: 401 });
  }
  const result = await getServices().styleMemory.getProfile(session.teacher.id);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: appErrorToHttpStatus(result.error.code) });
  }
  return NextResponse.json({ profile: result.value }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function PUT(request: Request) {
  const session = await teacherContext();
  if (!session.ok) {
    return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Sign in to update your profile." } }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Invalid JSON payload." } },
      { status: 400 },
    );
  }

  const parsed = updateProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Invalid profile payload." } },
      { status: 400 },
    );
  }

  const { styleMemory } = getServices();
  let latest = null;

  if (parsed.data.styleSample === null) {
    const cleared = await styleMemory.clearStyleSample(session.teacher.id);
    if (!cleared.ok) {
      return NextResponse.json({ error: cleared.error }, { status: appErrorToHttpStatus(cleared.error.code) });
    }
    latest = cleared.value;
  } else if (parsed.data.styleSample) {
    const saved = await styleMemory.saveStyleSample({
      userId: session.teacher.id,
      ...parsed.data.styleSample,
    });
    if (!saved.ok) {
      return NextResponse.json({ error: saved.error }, { status: appErrorToHttpStatus(saved.error.code) });
    }
    latest = saved.value;
  }

  if (parsed.data.preferences) {
    const prefs = await styleMemory.updatePreferences(
      session.teacher.id,
      parsed.data.preferences as Partial<TeacherPreferences>,
    );
    if (!prefs.ok) {
      return NextResponse.json({ error: prefs.error }, { status: appErrorToHttpStatus(prefs.error.code) });
    }
    latest = prefs.value;
  }

  return NextResponse.json({ profile: latest });
}
