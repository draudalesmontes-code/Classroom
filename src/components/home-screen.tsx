import Link from "next/link";
import { createSectionAction } from "@/app/actions";
import { BuildBox } from "@/components/build-box";
import { DeletePlanButton } from "@/components/delete-plan";
import { GenerationStages } from "@/components/generation-stages";
import { describeStages } from "@/lib/home";
import { formatWhen, statusLabel } from "@/lib/labels";

export type HomeDeck = { dayIndex: number; title: string };

export type HomePlan = {
  id: string;
  title: string;
  dayCount: number;
  status: string;
  updatedAt: string;
  sectionId: string | null;
  sourceCount: number;
  days: HomeDeck[];
};

export type HomeSection = { id: string; name: string };

const STEPS = [
  "Bring a link or a PDF you already teach from.",
  "Read the outline and change it before anything is locked in.",
  "Open each day's deck, then teach from the slides.",
];

export function HomeScreen({
  plans,
  sections,
  jobs,
  activeSection,
  notice,
}: {
  plans: HomePlan[];
  sections: HomeSection[];
  jobs: { planId: string; stage: string; status: string; dayIndex: number }[];
  activeSection: string | null;
  notice: string | null;
}) {
  const firstVisit = plans.length === 0;
  const visible = activeSection ? plans.filter((plan) => plan.sectionId === activeSection) : plans;
  const week = plans.find((plan) => plan.dayCount > 1);
  const inProgress = plans.find((plan) => plan.status === "draft" || plan.status === "outlining" || plan.status === "generating");
  const currentSection = sections.find((section) => section.id === activeSection);

  return (
    <>
      <BuildBox sections={sections} firstVisit={firstVisit} selectedSection={activeSection} />
      {notice ? (
        <p className="alert" role="alert">
          {notice}
        </p>
      ) : null}
      <details className="how" id="how-it-works" open={firstVisit}>
        <summary>How it works</summary>
        <ol className="quiet-steps">
          {STEPS.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </details>
      {!firstVisit && week ? (
        <Link className="continue-card" href={`/plans/${week.id}`}>
          <span>Continue this week's plan</span>
          <strong>{week.title || "Untitled plan"}</strong>
        </Link>
      ) : null}
      {inProgress ? (
        <GenerationStages
          stages={describeStages({
            status: inProgress.status,
            dayCount: inProgress.dayCount,
            jobs: jobs.filter((job) => job.planId === inProgress.id),
          })}
        />
      ) : null}
      <div className="home-layout">
        <nav className="section-nav" aria-label="Sections">
          <Link href="/" aria-current={activeSection ? undefined : "page"}>
            All decks
          </Link>
          {sections.map((section) => (
            <Link key={section.id} href={`/?section=${section.id}`} aria-current={section.id === activeSection ? "page" : undefined}>
              {section.name}
            </Link>
          ))}
          <form className="section-create" action={createSectionAction}>
            <label>
              <span className="visually-hidden">New section name</span>
              <input name="name" type="text" maxLength={80} placeholder="Section name" />
            </label>
            <button className="text-button" type="submit">
              + New section
            </button>
          </form>
        </nav>
        <div>
          <h2>{currentSection ? currentSection.name : "Recent decks"}</h2>
          {visible.length === 0 ? (
            <section className="panel quiet-empty">
              <p>{firstVisit ? "Your decks will show up here." : "Nothing in this section yet."}</p>
            </section>
          ) : (
            <ul className="deck-list">
              {visible.map((plan) => (
                <PlanCard key={plan.id} plan={plan} />
              ))}
            </ul>
          )}
        </div>
      </div>
    </>
  );
}

function PlanCard({ plan }: { plan: HomePlan }) {
  const title = plan.title || "Untitled plan";
  const week = plan.dayCount > 1;
  const onlyDay = plan.days.find((day) => day.dayIndex === 1);
  const href = !week && onlyDay ? `/plans/${plan.id}/days/1` : `/plans/${plan.id}`;
  return (
    <li className={week ? "deck-card week-card" : "deck-card"}>
      <div className="deck-card-top">
        <div>
          <p className="fine">{week ? `Week · ${plan.dayCount} decks` : "Deck"}</p>
          <h2>
            <Link href={href}>{title}</Link>
          </h2>
        </div>
      </div>
      <div className="meta">
        <span className="pill">{statusLabel(plan.status)}</span>
        <span>
          {plan.sourceCount} {plan.sourceCount === 1 ? "source" : "sources"}
        </span>
        <span>{formatWhen(plan.updatedAt)}</span>
      </div>
      {week ? (
        <div className="meta">
          {Array.from({ length: plan.dayCount }, (_, index) => {
            const day = index + 1;
            const written = plan.days.some((item) => item.dayIndex === day);
            return written ? (
              <Link key={day} className="chip" href={`/plans/${plan.id}/days/${day}`}>
                Day {day}
              </Link>
            ) : (
              <span key={day} className="chip quiet">
                Day {day}
              </span>
            );
          })}
        </div>
      ) : null}
      <div className="card-actions">
        <Link href={`/plans/${plan.id}`}>Open</Link>
        <DeletePlanButton planId={plan.id} />
      </div>
    </li>
  );
}
