import Link from "next/link";
import { notFound } from "next/navigation";
import { Slide } from "@/components/editor/slide";
import "../editor.css";
import { SignedOut } from "@/components/signed-out";
import { loadEditorDeck, getPlan } from "@/lib/data";
import { isUuid } from "@/lib/ids";
import { teacherContext } from "@/lib/teacher";
import { PrintButton } from "./print-button";
import { PptxButton } from "@/components/editor/pptx-button";

export default async function PrintPage({ params }: { params: Promise<{ planId: string; day: string }> }) {
  const { planId, day } = await params;
  const session = await teacherContext();
  if (!session.ok) return <SignedOut />;
  const dayIndex = Number(day);
  if (!isUuid(planId) || !Number.isInteger(dayIndex)) notFound();
  const plan = await getPlan(session.teacher.id, planId);
  if (!plan || dayIndex < 1 || dayIndex > plan.dayCount) notFound();
  const deck = await loadEditorDeck(session.teacher.id, planId, dayIndex);
  if (!deck || deck.slides.length === 0) notFound();
  return (
    <div className="editor">
      <div className="print-bar actions no-print">
        <Link className="button ghost" href={`/plans/${planId}/days/${dayIndex}`}>
          Back to the deck
        </Link>
        <a className="button secondary" href={`/api/plans/${planId}/days/${dayIndex}/pdf`}>Download PDF</a>
        <PptxButton href={`/api/plans/${planId}/days/${dayIndex}/pptx`} />
        <PrintButton />
      </div>
      {deck.slides.map((slide) => (
        <div className="print-slide" key={slide.id}>
          <Slide theme={deck.theme} slide={slide} />
        </div>
      ))}
    </div>
  );
}
