import { NextResponse } from "next/server";
import { loadEditorDeck, getPlan } from "@/lib/data";
import { isUuid } from "@/lib/ids";
import { deckToPptx, pptxFilename, PPTX_MIME } from "@/lib/export/pptx";
import { getServices } from "@/lib/container";
import { EXPORT_RATE_LIMIT } from "@/lib/domain/rate-limiter";
import { teacherContext } from "@/lib/teacher";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ planId: string; day: string }> }) {
  const { planId, day } = await context.params;
  const session = await teacherContext();
  if (!session.ok) return NextResponse.json({ error: "Sign in to use Homeroom." }, { status: 401 });
  const rate = await getServices().quota.checkRateLimit(session.teacher.id, EXPORT_RATE_LIMIT);
  if (!rate.ok) return NextResponse.json({ error: rate.error.message }, { status: 429 });
  const dayIndex = Number(day);
  if (!isUuid(planId) || !Number.isInteger(dayIndex)) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }
  const plan = await getPlan(session.teacher.id, planId);
  if (!plan || dayIndex < 1 || dayIndex > plan.dayCount) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }
  const deck = await loadEditorDeck(session.teacher.id, planId, dayIndex);
  if (!deck || deck.slides.length === 0) {
    return NextResponse.json({ error: "That day is not written yet." }, { status: 404 });
  }
  try {
    const title = deck.title || (plan.title || "Homeroom") + " day " + dayIndex;
    const bytes = await deckToPptx({ ...deck, title });
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "Content-Type": PPTX_MIME,
        "Content-Disposition": 'attachment; filename="' + pptxFilename(title) + '"',
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("pptx", error instanceof Error ? error.message.slice(0, 200) : "error");
    return NextResponse.json({ error: "The PowerPoint couldn't be built." }, { status: 500 });
  }
}
