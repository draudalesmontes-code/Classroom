import Link from "next/link";
import { notFound } from "next/navigation";
import { SlideFrame } from "@/components/slide-frame";
import { SignedOut } from "@/components/signed-out";
import { getDeck, getPlan } from "@/lib/data";
import { isUuid } from "@/lib/ids";
import { teacherContext } from "@/lib/teacher";
import { PrintButton } from "./print-button";

export default async function PrintPage({ params }: { params: Promise<{ planId: string; day: string }> }) {
  const { planId, day } = await params;
  const session = await teacherContext();
  if (!session.ok) return <SignedOut />;
  const dayIndex = Number(day);
  if (!isUuid(planId) || !Number.isInteger(dayIndex)) notFound();
  const plan = await getPlan(session.teacher.id, planId);
  if (!plan || dayIndex < 1 || dayIndex > plan.dayCount) notFound();
  const deck = await getDeck(session.teacher.id, planId, dayIndex);
  if (!deck || deck.slides.length === 0) notFound();
  const kicker = `Day ${dayIndex} of ${plan.dayCount}`;
  return (
    <div className="print-sheet">
      <div className="print-bar actions no-print">
        <Link className="button ghost" href={`/plans/${planId}/days/${dayIndex}`}>
          Back to the deck
        </Link>
        <PrintButton />
      </div>
      {deck.slides.map((slide, index) => (
        <div className="print-slide" key={slide.id}>
          <SlideFrame kicker={kicker} title={slide.title} bullets={slide.bullets} index={index} total={deck.slides.length} />
        </div>
      ))}
    </div>
  );
}
