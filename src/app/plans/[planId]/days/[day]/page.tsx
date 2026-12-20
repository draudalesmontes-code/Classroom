import Link from "next/link";
import { notFound } from "next/navigation";
import { StartBlankDay } from "../../start-blank-day";
import { DeckEditor } from "./deck-editor";
import { SignedOut } from "@/components/signed-out";
import { loadEditorDeck, getPlan, listSources, monthlyImageAllowance, loadLessonContext } from "@/lib/data";
import { isUuid } from "@/lib/ids";
import { lessonContextToPrompt } from "@/lib/lesson-context";
import { teacherContext } from "@/lib/teacher";

export default async function DayPage({
  params,
  searchParams,
}: {
  params: Promise<{ planId: string; day: string }>;
  searchParams: Promise<{ present?: string }>;
}) {
  const [{ planId, day }, query] = await Promise.all([params, searchParams]);
  const session = await teacherContext();
  if (!session.ok) return <SignedOut />;
  const dayIndex = Number(day);
  if (!isUuid(planId) || !Number.isInteger(dayIndex)) notFound();
  const plan = await getPlan(session.teacher.id, planId);
  if (!plan || dayIndex < 1 || dayIndex > plan.dayCount) notFound();
  const [deck, allowance, context] = await Promise.all([
    loadEditorDeck(session.teacher.id, planId, dayIndex),
    monthlyImageAllowance(session.teacher.id),
    loadLessonContext(session.teacher.id, planId),
  ]);
  if (!deck || deck.slides.length === 0) {
    const blank = plan.status === "ready" && !deck && !(await listSources(session.teacher.id, planId)).length;
    return (
      <section className="panel">
        <h1>Day {dayIndex} is not written yet</h1>
        {blank ? (
          <StartBlankDay planId={planId} day={dayIndex} />
        ) : (
          <p>Go back to the plan and write the remaining days.</p>
        )}
        <Link className="button" href={`/plans/${planId}`}>
          Plan overview
        </Link>
      </section>
    );
  }
  return (
    <DeckEditor
      key={deck.id}
      initial={deck}
      route={{ planId, day: dayIndex, dayCount: plan.dayCount }}
      left={allowance.left}
      initialPresent={query.present === "1"}
      context={lessonContextToPrompt(context && { ...context, sourceFiles: [] })}
    />
  );
}
