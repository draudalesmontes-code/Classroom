import Link from "next/link";
import { notFound } from "next/navigation";
import { PreviewView } from "./preview-view";
import { SignedOut } from "@/components/signed-out";
import { getDeck, getPlan } from "@/lib/data";
import { isUuid } from "@/lib/ids";
import { teacherContext } from "@/lib/teacher";

export default async function PreviewPage({ params }: { params: Promise<{ planId: string; day: string }> }) {
  const { planId, day } = await params;
  const session = await teacherContext();
  if (!session.ok) return <SignedOut reason={session.reason} />;
  const dayIndex = Number(day);
  if (!isUuid(planId) || !Number.isInteger(dayIndex)) notFound();
  const plan = await getPlan(session.teacher.id, planId);
  if (!plan || dayIndex < 1 || dayIndex > plan.dayCount) notFound();
  const deck = await getDeck(session.teacher.id, planId, dayIndex);
  if (!deck || deck.slides.length === 0) {
    return (
      <section className="panel">
        <h1>Nothing to preview yet</h1>
        <Link className="button" href={`/plans/${planId}`}>
          Plan overview
        </Link>
      </section>
    );
  }
  return (
    <PreviewView
      kicker={`Day ${dayIndex} of ${plan.dayCount} · ${deck.title}`}
      backHref={`/plans/${planId}/days/${dayIndex}`}
      slides={deck.slides.map((slide) => ({ title: slide.title, bullets: slide.bullets }))}
    />
  );
}
