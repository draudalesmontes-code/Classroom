import { NextResponse } from "next/server";
import { z } from "zod";
import { getServices } from "@/lib/container";
import { appErrorToHttpStatus } from "@/lib/domain/result";
import type { EditorDeck } from "@/lib/editor/types";
import { isUuid } from "@/lib/ids";
import { teacherContext } from "@/lib/teacher";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const postSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("checkpoint"),
    reason: z.enum(["auto", "manual", "pre_ai"]),
    version: z.number().int().min(1),
    deck: z.object({
      id: z.string().min(1),
      title: z.string(),
      theme: z.string().optional(),
      slides: z.array(z.record(z.string(), z.unknown())).min(1),
    }),
  }),
  z.object({
    action: z.literal("restore"),
    revisionId: z.string().uuid(),
    expectedVersion: z.number().int().min(1),
    currentTheme: z.string().optional(),
  }),
]);

export async function GET(
  _request: Request,
  context: { params: Promise<{ deckId: string }> },
) {
  const { deckId } = await context.params;
  const session = await teacherContext();
  if (!session.ok) {
    return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Sign in to view history." } }, { status: 401 });
  }
  if (!isUuid(deckId)) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Deck not found." } }, { status: 404 });
  }

  const result = await getServices().autosave.listRevisions(session.teacher.id, deckId);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: appErrorToHttpStatus(result.error.code) });
  }
  return NextResponse.json({ revisions: result.value }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ deckId: string }> },
) {
  const { deckId } = await context.params;
  const session = await teacherContext();
  if (!session.ok) {
    return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Sign in to manage history." } }, { status: 401 });
  }
  if (!isUuid(deckId)) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Deck not found." } }, { status: 404 });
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

  const parsed = postSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Invalid revision request." } },
      { status: 400 },
    );
  }

  const services = getServices();
  if (parsed.data.action === "checkpoint") {
    if (parsed.data.deck.id !== deckId) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: "Deck ID mismatch." } },
        { status: 400 },
      );
    }
    const result = await services.autosave.createCheckpoint({
      userId: session.teacher.id,
      deck: parsed.data.deck as unknown as EditorDeck,
      version: parsed.data.version,
      reason: parsed.data.reason,
    });
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: appErrorToHttpStatus(result.error.code) });
    }
    return NextResponse.json({ revision: result.value }, { status: 201 });
  }

  const restored = await services.autosave.restoreRevision({
    userId: session.teacher.id,
    deckId,
    revisionId: parsed.data.revisionId,
    expectedVersion: parsed.data.expectedVersion,
    currentTheme: parsed.data.currentTheme as EditorDeck["theme"],
  });
  if (!restored.ok) {
    return NextResponse.json({ error: restored.error }, { status: appErrorToHttpStatus(restored.error.code) });
  }
  return NextResponse.json(restored.value);
}
