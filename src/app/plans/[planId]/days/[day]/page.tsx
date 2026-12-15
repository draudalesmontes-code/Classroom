import Link from "next/link";
import { notFound } from "next/navigation";
import { DeckEditor } from "./deck-editor";
import { SignedOut } from "@/components/signed-out";
import { aiStatus } from "@/lib/ai";
import { getDeck, getPlan, listDecks } from "@/lib/data";
import { isUuid } from "@/lib/ids";
import { citationLabel, httpsHref } from "@/lib/notes";
import { teacherContext } from "@/lib/teacher";

export default async function DayPage({ params }: { params: Promise<{ planId: string; day: string }> }) {
  const { planId, day } = await params;
  const session = await teacherContext();
  if (!session.ok) return <SignedOut reason={session.reason} />;
  const dayIndex = Number(day);
  if (!isUuid(planId) || !Number.isInteger(dayIndex)) notFound();
  const plan = await getPlan(session.teacher.id, planId);
  if (!plan || dayIndex < 1 || dayIndex > plan.dayCount) notFound();
  const [deck, decks] = await Promise.all([
    getDeck(session.teacher.id, planId, dayIndex),
    listDecks(session.teacher.id, planId),
  ]);
  if (!deck || deck.slides.length === 0) {
    return (
      <section className="panel">
        <h1>Day {dayIndex} is not written yet</h1>
        <p>Go back to the plan and write the remaining days.</p>
        <Link className="button" href={`/plans/${planId}`}>
          Plan overview
        </Link>
      </section>
    );
  }
  const ai = aiStatus();
  const prev = decks.some((item) => item.dayIndex === dayIndex - 1) ? `/plans/${planId}/days/${dayIndex - 1}` : null;
  const next = decks.some((item) => item.dayIndex === dayIndex + 1) ? `/plans/${planId}/days/${dayIndex + 1}` : null;
  return (
    <DeckEditor
      planId={planId}
      planTitle={plan.title || "Untitled plan"}
      dayIndex={dayIndex}
      dayCount={plan.dayCount}
      deckTitle={deck.title}
      prevHref={prev}
      nextHref={next}
      sample={ai.mode === "sample"}
      model={ai.model}
      slides={deck.slides.map((slide) => ({
        id: slide.id,
        title: slide.title,
        bullets: slide.bullets,
        notes: slide.notes,
        citations: slide.citations
          .filter((citation) => citation.target === "title" || citation.target === "bullet")
          .map((citation) => ({
            target: citation.target as "title" | "bullet",
            targetIndex: citation.targetIndex,
            chunkId: citation.chunkId,
            claim: citation.claim,
            href: httpsHref(citation.url),
            label: citationLabel(
              { title: citation.labelTitle, kind: citation.kind, url: citation.url, filename: citation.filename },
              { pageNumber: citation.pageNumber, chunkIndex: citation.chunkIndex },
            ),
          })),
      }))}
    />
  );
}
