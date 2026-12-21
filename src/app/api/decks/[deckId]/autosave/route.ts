import { NextResponse } from "next/server";
import { z } from "zod";
import { getServices } from "@/lib/container";
import { appErrorToHttpStatus } from "@/lib/domain/result";
import type { EditorDeck } from "@/lib/editor/types";
import { isUuid } from "@/lib/ids";
import { teacherContext } from "@/lib/teacher";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const autosavePayloadSchema = z.object({
  deck: z.object({
    id: z.string().min(1),
    title: z.string(),
    theme: z.string().optional(),
    slides: z.array(z.record(z.string(), z.unknown())).min(1),
  }),
  expectedVersion: z.number().int().min(1),
  mutationId: z.string().min(1).max(128).optional(),
  lastCheckpointAtMs: z.number().nullable().optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ deckId: string }> },
) {
  const { deckId } = await context.params;
  const session = await teacherContext();
  if (!session.ok) {
    return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Sign in to load this deck." } }, { status: 401 });
  }
  if (!isUuid(deckId)) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Deck not found." } }, { status: 404 });
  }

  const result = await getServices().autosave.loadDeck(session.teacher.id, deckId);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: appErrorToHttpStatus(result.error.code) });
  }
  return NextResponse.json(result.value, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ deckId: string }> },
) {
  const { deckId } = await context.params;
  const session = await teacherContext();
  if (!session.ok) {
    return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Sign in to save this deck." } }, { status: 401 });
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

  const parsed = autosavePayloadSchema.safeParse(body);
  if (!parsed.success || parsed.data.deck.id !== deckId) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Invalid autosave payload." } },
      { status: 400 },
    );
  }

  const result = await getServices().autosave.saveDeck({
    userId: session.teacher.id,
    deck: parsed.data.deck as unknown as EditorDeck,
    expectedVersion: parsed.data.expectedVersion,
    mutationId: parsed.data.mutationId,
    lastCheckpointAtMs: parsed.data.lastCheckpointAtMs,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: appErrorToHttpStatus(result.error.code) });
  }

  return NextResponse.json(result.value, { headers: { "Cache-Control": "private, no-store" } });
}
