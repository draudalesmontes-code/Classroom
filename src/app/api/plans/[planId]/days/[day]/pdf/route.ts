import { NextResponse } from "next/server";
import { loadEditorDeck, getPlan } from "@/lib/data";
import { isUuid } from "@/lib/ids";
import { deckDocument } from "@/lib/pdf/document";
import { renderSlidesPdf } from "@/lib/pdf/render";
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
    const bytes = await renderSlidesPdf(
      deckDocument({
        planTitle: plan.title || "Untitled plan",
        dayIndex,
        dayCount: plan.dayCount,
        deckTitle: deck.title,
        theme: deck.theme,
        slides: deck.slides,
      }),
    );
    return new NextResponse(Buffer.from(bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="homeroom-day-${dayIndex}.pdf"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("pdf", error instanceof Error ? error.message.slice(0, 200) : "error");
    return NextResponse.json({ error: "The PDF couldn't be built. Use Print to PDF instead." }, { status: 500 });
  }
}
