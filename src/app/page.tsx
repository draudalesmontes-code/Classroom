import Link from "next/link";
import { DeletePlanButton } from "@/components/delete-plan";
import { SignedOut } from "@/components/signed-out";
import { listDeckLinks, listPlans } from "@/lib/data";
import { formatWhen, statusLabel } from "@/lib/labels";
import { teacherContext } from "@/lib/teacher";

export default async function HomePage() {
  const session = await teacherContext();
  if (!session.ok) return <SignedOut reason={session.reason} />;
  const [plans, decks] = await Promise.all([listPlans(session.teacher.id), listDeckLinks(session.teacher.id)]);
  return (
    <>
      <section className="home-hero">
        <div>
          <h1>Lesson decks from the reading you already assigned.</h1>
          <p className="lede">
            Paste a public page or a PDF. Homeroom drafts a multi-day outline, then a slide deck for each day with the source on every point.
          </p>
        </div>
        <Link className="button" href="/plans/new" data-testid="new-plan">
          New plan
        </Link>
      </section>
      <h2>Recent decks</h2>
      {plans.length === 0 ? (
        <section className="panel">
          <p>No decks yet. Start with a page you already teach from.</p>
        </section>
      ) : (
        <ul className="deck-list">
          {plans.map((plan) => {
            const days = decks.filter((deck) => deck.planId === plan.id);
            const title = plan.title || "Untitled plan";
            return (
              <li key={plan.id} className="deck-card">
                <div className="deck-card-top">
                  <h2>
                    <Link href={`/plans/${plan.id}`}>{title}</Link>
                  </h2>
                </div>
                <div className="meta">
                  <span className="pill">{statusLabel(plan.status)}</span>
                  <span>
                    {plan.dayCount} {plan.dayCount === 1 ? "day" : "days"}
                  </span>
                  <span>
                    {plan.sourceCount} {plan.sourceCount === 1 ? "source" : "sources"}
                  </span>
                  <span>{formatWhen(plan.updatedAt)}</span>
                </div>
                {days.length > 0 ? (
                  <div className="meta">
                    {days.map((day) => (
                      <Link key={day.dayIndex} className="chip" href={`/plans/${plan.id}/days/${day.dayIndex}`}>
                        Day {day.dayIndex}
                      </Link>
                    ))}
                  </div>
                ) : null}
                <div className="card-actions">
                  <Link href={`/plans/${plan.id}`}>Open</Link>
                  <DeletePlanButton planId={plan.id} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
