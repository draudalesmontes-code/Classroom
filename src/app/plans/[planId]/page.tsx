import Link from "next/link";
import { notFound } from "next/navigation";
import { StartBlankDay } from "./start-blank-day";
import { ContinueDecks } from "./continue-decks";
import { OutlineDraft } from "./outline-draft";
import { OutlineEditor } from "./outline-editor";
import { DeletePlanButton } from "@/components/delete-plan";
import { GenerationStages } from "@/components/generation-stages";
import { SampleBanner } from "@/components/sample-banner";
import { SignedOut } from "@/components/signed-out";
import { aiStatus } from "@/lib/ai";
import { requestedSlides } from "@/lib/lesson-context";
import { loadLessonContext, getPlan, listDecks, listJobs, listOutline, listSources, markReadyIfComplete } from "@/lib/data";
import { describeStages } from "@/lib/home";
import { isUuid } from "@/lib/ids";
import { httpsHref } from "@/lib/notes";
import { statusLabel } from "@/lib/labels";
import { teacherContext } from "@/lib/teacher";

export default async function PlanPage({ params }: { params: Promise<{ planId: string }> }) {
  const { planId } = await params;
  const session = await teacherContext();
  if (!session.ok) return <SignedOut />;
  if (!isUuid(planId)) notFound();
  const plan = await getPlan(session.teacher.id, planId);
  if (!plan) notFound();
  const healed = plan.status === "generating" || plan.status === "error" ? await markReadyIfComplete(session.teacher.id, planId) : false;
  const status = healed ? "ready" : plan.status;
  const [sources, outline, decks, jobs] = await Promise.all([
    listSources(session.teacher.id, planId),
    listOutline(session.teacher.id, planId),
    listDecks(session.teacher.id, planId),
    listJobs(session.teacher.id),
  ]);
  const stages = (
    <GenerationStages
      stages={describeStages({
        status,
        dayCount: plan.dayCount,
        jobs: jobs.filter((job) => job.planId === planId),
      })}
    />
  );
  const ai = aiStatus();

  if (status === "draft" || status === "outlining" || (status === "error" && outline.length === 0 && decks.length === 0)) {
    return (
      <>
        {stages}
        <OutlineDraft planId={planId} initialError={status === "error" ? plan.error : null} />
      </>
    );
  }

  if (status === "outline") {
    return (
      <OutlineEditor
        planId={planId}
        title={plan.title}
        sources={sources.map((source) => source.filename || source.title || source.url || "Source")}
        days={outline.map((day) => ({
          title: day.title,
          objectives: day.objectives,
          points: day.points.map((point) => point.text),
        }))}
        sample={ai.mode === "sample"}
        model={ai.model}
        defaultSlides={requestedSlides(await loadLessonContext(session.teacher.id, planId)) ?? 12}
        allowAddDay={plan.dayCount > 1}
      />
    );
  }

  const title = plan.title || "Untitled plan";
  const missing = Array.from({ length: plan.dayCount }, (_, index) => index + 1).filter(
    (day) => !decks.some((deck) => deck.dayIndex === day),
  );
  const blankWeek = sources.length === 0 && missing.length > 0;
  return (
    <>
      {sources.length > 0 && ai.mode === "sample" ? <SampleBanner model={ai.model} /> : null}
      <div className="overview-head">
        <div>
          <p className="fine">{statusLabel(status)}</p>
          <h1>{title}</h1>
          <p className="lede">
            {blankWeek
              ? "Choose a day to start a blank deck or continue editing."
              : plan.dayCount === 1
                ? "Open your deck to edit, present or export it."
                : `${plan.dayCount} linked decks. Open a day, then use previous and next to move through the plan.`}
          </p>
        </div>
        <DeletePlanButton planId={planId} label="Remove plan" />
      </div>
      {status === "generating" ? stages : null}
      {plan.error && status === "error" ? (
        <p className="alert" role="alert">
          {plan.error}
        </p>
      ) : null}
      {sources.length > 0 ? <ContinueDecks planId={planId} missing={missing} dayCount={plan.dayCount} /> : null}
      <div className="day-grid">
        {Array.from({ length: plan.dayCount }, (_, index) => {
          const day = index + 1;
          const deck = decks.find((item) => item.dayIndex === day);
          const outlineDay = outline.find((item) => item.dayIndex === day);
          if (!deck) {
            return (
              <article key={day} className="panel">
                <p className="fine">Day {day}</p>
                <h2>{outlineDay?.title || `Day ${day}`}</h2>
                {sources.length > 0 ? (
                  <p>This deck is still waiting to be written.</p>
                ) : (
                  <StartBlankDay planId={planId} day={day} />
                )}
              </article>
            );
          }
          return (
            <Link key={day} className="panel day-tile" href={`/plans/${planId}/days/${day}`}>
              <p className="fine">Day {day}</p>
              <h2>{deck.title}</h2>
              <p>Open the deck</p>
            </Link>
          );
        })}
      </div>
      {sources.length > 0 ? <section className="source-list">
        <h2>Sources</h2>
        {sources.map((source) => {
          const href = httpsHref(source.url);
          return (
            <article key={source.id} className="source-card">
              <strong>{source.title}</strong>
              <p className="fine">{source.kind === "url" ? "Link" : source.kind === "pdf" ? "PDF" : "Text file"}</p>
              {href ? (
                <a href={href} target="_blank" rel="noreferrer">
                  {href}
                </a>
              ) : (
                <p>{source.filename}</p>
              )}
            </article>
          );
        })}
      </section> : null}
    </>
  );
}
