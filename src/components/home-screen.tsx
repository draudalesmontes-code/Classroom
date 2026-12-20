import Link from "next/link";
import { createSectionAction } from "@/app/actions";
import { signOut } from "@/app/login/actions";
import { BuildBox } from "@/components/build-box";
import { DeletePlanButton } from "@/components/delete-plan";
import { GenerationStages } from "@/components/generation-stages";
import { Icon } from "@/components/icon";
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

const SECTION_ICONS = ["leaf", "book", "chat", "folder"];
const SECTION_COLORS = ["var(--sn-icon1)", "var(--sn-icon2)", "var(--sn-icon3)"];

export function HomeScreen({
  plans,
  sections,
  jobs,
  activeSection,
  notice,
  teacherName,
  onDemoBuild,
}: {
  plans: HomePlan[];
  sections: HomeSection[];
  jobs: { planId: string; stage: string; status: string; dayIndex: number }[];
  activeSection: string | null;
  notice: string | null;
  teacherName: string;
  onDemoBuild?: (form: FormData) => Promise<void>;
}) {
  const home = onDemoBuild ? "/demo/mvp" : "/";
  const firstVisit = plans.length === 0;
  const visible = activeSection ? plans.filter((plan) => plan.sectionId === activeSection) : plans;
  const week = plans.find((plan) => plan.dayCount > 1);
  const inProgress = plans.find(
    (plan) => plan.status === "draft" || plan.status === "outlining" || plan.status === "generating",
  );
  const currentSection = sections.find((section) => section.id === activeSection);
  const greetingName = teacherName.trim().split(/\s+/)[0] || "there";

  return (
    <div className="sunny-shell">
      <aside className="sunny-side">
        <Link href={home} className="side-brand">
          <span className="side-mark" aria-hidden="true">
            <Icon name="book" size={24} color="var(--sn-primaryink)" />
          </span>
          Homeroom
        </Link>
        <Link className="side-link" href={home} aria-current={activeSection ? undefined : "page"}>
          <span className="side-icon" aria-hidden="true">
            <Icon name="home" size={22} />
          </span>
          <span>Home</span>
          <span className="side-count">{plans.length}</span>
        </Link>
        <p className="side-kicker">My sections</p>
        {sections.map((section, index) => {
          const count = plans.filter((plan) => plan.sectionId === section.id).length;
          return (
            <Link
              key={section.id}
              className="side-link"
              href={`/?section=${section.id}`}
              aria-current={section.id === activeSection ? "page" : undefined}
            >
              <span
                className="side-icon"
                style={{ background: SECTION_COLORS[index % SECTION_COLORS.length] }}
                aria-hidden="true"
              >
                <Icon name={SECTION_ICONS[index % SECTION_ICONS.length]!} size={22} />
              </span>
              <span>{section.name}</span>
              <span className="side-count">{count}</span>
            </Link>
          );
        })}
        {onDemoBuild ? (
          <p className="side-hint">Demo · your own topic and sources</p>
        ) : (
          <>
            <form className="side-new" action={createSectionAction}>
              <label>
                <span className="visually-hidden">New section name</span>
                <input name="name" type="text" maxLength={80} placeholder="Section name" />
              </label>
              <button type="submit">
                <Icon name="plus" size={20} />
                New section
              </button>
            </form>
            {firstVisit ? <p className="side-hint">Group decks by class or unit here.</p> : null}
          </>
        )}
        <div className="side-spacer" />
        <a className="side-help" href="#how-it-works">
          <Icon name="help" size={20} />
          How it works
        </a>
        {!onDemoBuild && (
          <div className="side-foot">
            <Link href="/settings">Usage</Link>
            <form action={signOut}>
              <button className="text-button" type="submit">
                Sign out
              </button>
            </form>
          </div>
        )}
      </aside>
      <div className="sunny-main">
        <div className="hello">
          <span className="hello-mark" aria-hidden="true">
            <Icon name="wave" size={38} />
          </span>
          <div>
            <h1>
              {firstVisit
                ? "Hi there! What are we teaching today?"
                : `Hi, ${greetingName}. What are we teaching today?`}
            </h1>
            <p>
              {firstVisit
                ? "Tell us the topic and we'll draft the slides, with sources on every one."
                : week
                  ? `${week.title || "This week's plan"} is ready when you are.`
                  : "Your decks are right where you left them."}
            </p>
          </div>
        </div>
        <BuildBox
          onDemoBuild={onDemoBuild}
          sections={sections}
          firstVisit={firstVisit}
          selectedSection={activeSection}
        />
        {notice ? (
          <p className="alert" role="alert">
            {notice}
          </p>
        ) : null}
        {!firstVisit && week ? <ContinueCard plan={week} /> : null}
        {inProgress ? (
          <GenerationStages
            stages={describeStages({
              status: inProgress.status,
              dayCount: inProgress.dayCount,
              jobs: jobs.filter((job) => job.planId === inProgress.id),
            })}
          />
        ) : null}
        <details className="how" id="how-it-works" open={firstVisit}>
          <summary>How it works</summary>
          <ol className="step-row">
            {(onDemoBuild
              ? ["Type a topic, paste links or attach PDF/text curriculum, then choose your class length.", ...STEPS.slice(1)]
              : STEPS
            ).map((step, index) => (
              <li key={step} className={`step-card step-${index + 1}`}>
                <span>{index + 1}</span>
                <p>{step}</p>
              </li>
            ))}
          </ol>
        </details>
        {firstVisit ? null : (
          <section className="recent">
            <h2>{currentSection ? currentSection.name : "Recent decks"}</h2>
            {visible.length === 0 ? (
              <section className="panel quiet-empty">
                <p>Nothing in this section yet.</p>
              </section>
            ) : (
              <ul className="deck-list">
                {visible.map((plan) => (
                  <PlanCard
                    key={plan.id}
                    plan={plan}
                    sectionName={sections.find((section) => section.id === plan.sectionId)?.name ?? ""}
                  />
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

function ContinueCard({ plan }: { plan: HomePlan }) {
  const next = nextDay(plan);
  return (
    <Link className="continue-card" href={`/plans/${plan.id}`}>
      <span>
        <span className="continue-kicker">Continue this week's plan</span>
        <strong>{plan.title || "Untitled plan"}</strong>
        <span className="continue-meta">
          Day {next} of {plan.dayCount}
        </span>
      </span>
      <span className="button">Open</span>
    </Link>
  );
}

function PlanCard({ plan, sectionName }: { plan: HomePlan; sectionName: string }) {
  const title = plan.title || "Untitled plan";
  const week = plan.dayCount > 1;
  const onlyDay = plan.days.find((day) => day.dayIndex === 1);
  const href = !week && onlyDay ? `/plans/${plan.id}/days/1` : `/plans/${plan.id}`;
  const upcoming = nextDay(plan);
  return (
    <li className={week ? "deck-card week-card" : "deck-card"}>
      <div className="deck-thumb" aria-hidden="true">
        <Icon name={week ? "book" : "folder"} size={48} />
      </div>
      <div className="deck-body">
        {sectionName ? (
          <p className="fine deck-section">
            <Icon name="folder" size={16} />
            {sectionName}
          </p>
        ) : (
          <p className="fine">{week ? "Week" : "Deck"}</p>
        )}
        <h3>
          <Link href={href}>{title}</Link>
        </h3>
        {week ? <p className="fine">Week · {plan.dayCount} linked day decks</p> : null}
        {week ? (
          <div className="day-chips">
            {Array.from({ length: plan.dayCount }, (_, index) => {
              const day = index + 1;
              const written = plan.days.some((item) => item.dayIndex === day);
              const label = written ? `Day ${day}` : day === upcoming ? `Day ${day} · next` : `Day ${day}`;
              return written ? (
                <Link key={day} className="chip done" href={`/plans/${plan.id}/days/${day}`}>
                  <Icon name="check" size={12} />
                  {label}
                </Link>
              ) : (
                <span key={day} className={day === upcoming ? "chip next" : "chip quiet"}>
                  {label}
                </span>
              );
            })}
          </div>
        ) : null}
        <div className="card-actions">
          <span className="fine">
            {statusLabel(plan.status)} · {plan.sourceCount} {plan.sourceCount === 1 ? "source" : "sources"} ·{" "}
            {formatWhen(plan.updatedAt)}
          </span>
          <DeletePlanButton planId={plan.id} />
        </div>
      </div>
    </li>
  );
}

function nextDay(plan: HomePlan): number {
  for (let day = 1; day <= plan.dayCount; day += 1) {
    if (!plan.days.some((item) => item.dayIndex === day)) return day;
  }
  return plan.dayCount;
}
