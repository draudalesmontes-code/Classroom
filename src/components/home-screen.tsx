"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { createSectionClient, movePlanSection, removePlan } from "@/app/actions";
import { signOut } from "@/app/login/actions";
import { BuildBox } from "@/components/build-box";
import { DeckCover } from "@/components/deck-cover";
import { GenerationStages } from "@/components/generation-stages";
import { Icon } from "@/components/icon";
import {
  countBySection,
  filterPlans,
  formatRelativeTime,
  totalSlides,
  type HomeDeck,
  type HomePlan,
  type HomeSection,
  type SectionFilter,
} from "@/lib/dashboard";
import { describeStages } from "@/lib/home";
import { statusLabel } from "@/lib/labels";

export type { HomeDeck, HomePlan, HomeSection };

const STEPS = [
  "Bring a link or a PDF you already teach from.",
  "Read the outline and change it before anything is locked in.",
  "Open each day's deck, then teach from the slides.",
];

const SECTION_ICONS = ["leaf", "book", "chat", "folder"];
const SECTION_COLORS = ["var(--sn-icon1)", "var(--sn-icon2)", "var(--sn-icon3)"];

export type HomeScreenDemoHandlers = {
  onOpenPlan: (planId: string, dayIndex?: number, opts?: { present?: boolean; print?: boolean }) => void;
  onDeletePlan: (planId: string) => void;
  onMovePlan: (planId: string, sectionId: string | null) => void;
  onCreateSection: (name: string) => { ok: true; section: HomeSection } | { ok: false; error: string };
  onSelectSection: (section: SectionFilter) => void;
  onExportPptx: (planId: string, dayIndex: number) => Promise<void>;
};

export function HomeScreen({
  plans,
  sections,
  jobs,
  activeSection,
  notice,
  teacherName,
  onDemoBuild,
  demoHandlers,
  initialComposerOpen = false,
}: {
  plans: HomePlan[];
  sections: HomeSection[];
  jobs: { planId: string; stage: string; status: string; dayIndex: number }[];
  activeSection: string | null;
  notice: string | null;
  teacherName: string;
  onDemoBuild?: (form: FormData) => Promise<void>;
  demoHandlers?: HomeScreenDemoHandlers;
  initialComposerOpen?: boolean;
}) {
  const router = useRouter();
  const isDemo = Boolean(onDemoBuild);
  const home = isDemo ? "/demo/mvp" : "/";
  const firstVisit = plans.length === 0;

  const [sectionFilter, setSectionFilter] = useState<SectionFilter>(activeSection ?? "all");
  const [search, setSearch] = useState("");
  const [composerOpen, setComposerOpen] = useState(initialComposerOpen);
  const [newSectionName, setNewSectionName] = useState("");
  const [sectionBusy, setSectionBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(notice);
  const [exportMenuPlanId, setExportMenuPlanId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyPlanId, setBusyPlanId] = useState<string | null>(null);

  useEffect(() => {
    setSectionFilter(activeSection ?? "all");
  }, [activeSection]);

  useEffect(() => {
    if (notice) setFeedback(notice);
  }, [notice]);

  useEffect(() => {
    if (!exportMenuPlanId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setExportMenuPlanId(null);
    };
    const onClick = () => setExportMenuPlanId(null);
    window.addEventListener("keydown", onKey);
    window.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("click", onClick);
    };
  }, [exportMenuPlanId]);

  const counts = useMemo(() => countBySection(plans, sections), [plans, sections]);
  const visible = useMemo(
    () => filterPlans(plans, { sectionFilter, query: search }),
    [plans, sectionFilter, search],
  );
  const inProgress = plans.find(
    (plan) => plan.status === "draft" || plan.status === "outlining" || plan.status === "generating",
  );
  const currentSection =
    sectionFilter !== "all" && sectionFilter !== "unfiled"
      ? sections.find((section) => section.id === sectionFilter)
      : null;
  const greetingName = teacherName.trim().split(/\s+/)[0] || "there";

  function selectSection(next: SectionFilter) {
    setSectionFilter(next);
    if (demoHandlers) {
      demoHandlers.onSelectSection(next);
    } else if (next === "all") {
      router.push("/");
    } else {
      router.push(`/?section=${encodeURIComponent(next)}`);
    }
  }

  async function handleCreateSection(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = newSectionName.trim();
    if (!trimmed) return;
    setSectionBusy(true);
    setFeedback(null);
    try {
      if (demoHandlers) {
        const res = demoHandlers.onCreateSection(trimmed);
        if (!res.ok) {
          setFeedback(res.error);
        } else {
          setNewSectionName("");
          selectSection(res.section.id);
        }
      } else {
        const res = await createSectionClient(trimmed);
        if (!res.ok) {
          setFeedback(res.error);
        } else {
          setNewSectionName("");
          router.push(`/?section=${encodeURIComponent(res.section.id)}`);
          router.refresh();
        }
      }
    } finally {
      setSectionBusy(false);
    }
  }

  async function handleMoveSection(planId: string, nextSectionId: string | null) {
    setFeedback(null);
    if (demoHandlers) {
      demoHandlers.onMovePlan(planId, nextSectionId);
      return;
    }
    setBusyPlanId(planId);
    try {
      const res = await movePlanSection(planId, nextSectionId);
      if (!res.ok) {
        setFeedback(res.error);
      } else {
        router.refresh();
      }
    } finally {
      setBusyPlanId(null);
    }
  }

  async function handleDeletePlan(planId: string) {
    setFeedback(null);
    if (demoHandlers) {
      demoHandlers.onDeletePlan(planId);
      setConfirmDeleteId(null);
      return;
    }
    setBusyPlanId(planId);
    try {
      const res = await removePlan(planId);
      if (!res.ok) {
        setFeedback(res.error);
      } else {
        setConfirmDeleteId(null);
        router.refresh();
      }
    } finally {
      setBusyPlanId(null);
    }
  }

  async function handleExportPptx(plan: HomePlan, dayIndex: number) {
    setExportMenuPlanId(null);
    setFeedback(null);
    setBusyPlanId(plan.id);
    try {
      if (demoHandlers) {
        await demoHandlers.onExportPptx(plan.id, dayIndex);
      } else {
        const res = await fetch(`/api/plans/${plan.id}/days/${dayIndex}/pptx`);
        if (!res.ok) throw new Error("Could not download PowerPoint file.");
        if (!res.headers.get("content-type")?.includes("presentationml")) {
          throw new Error("The server did not return a PowerPoint file.");
        }
        const match = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "");
        const url = URL.createObjectURL(await res.blob());
        const a = document.createElement("a");
        a.href = url;
        a.download = match?.[1] ?? "homeroom-deck.pptx";
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
      }
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Could not export PowerPoint file.");
    } finally {
      setBusyPlanId(null);
    }
  }

  const headingLabel =
    sectionFilter === "unfiled"
      ? "Unfiled decks"
      : currentSection
        ? currentSection.name
        : "Your decks";

  return (
    <div className="sunny-shell">
      <aside className="sunny-side">
        <Link
          href={home}
          className="side-brand"
          onClick={(e) => {
            if (demoHandlers) {
              e.preventDefault();
              selectSection("all");
            }
          }}
        >
          <span className="side-mark" aria-hidden="true">
            <Icon name="book" size={24} color="var(--sn-primaryink)" />
          </span>
          Homeroom
        </Link>

        <button
          type="button"
          className="side-link side-button"
          aria-current={sectionFilter === "all" ? "page" : undefined}
          onClick={() => selectSection("all")}
        >
          <span className="side-icon" aria-hidden="true">
            <Icon name="home" size={20} />
          </span>
          <span>All decks</span>
          <span className="side-count">{counts.all}</span>
        </button>

        {!firstVisit && (counts.unfiled > 0 || sections.length > 0) ? (
          <button
            type="button"
            className="side-link side-button"
            aria-current={sectionFilter === "unfiled" ? "page" : undefined}
            onClick={() => selectSection("unfiled")}
          >
            <span className="side-icon" aria-hidden="true">
              <Icon name="folder" size={20} />
            </span>
            <span>Unfiled</span>
            <span className="side-count">{counts.unfiled}</span>
          </button>
        ) : null}

        <p className="side-kicker">My sections</p>
        {sections.map((section, index) => {
          const count = counts.bySection[section.id] ?? 0;
          return (
            <button
              key={section.id}
              type="button"
              className="side-link side-button"
              aria-current={sectionFilter === section.id ? "page" : undefined}
              onClick={() => selectSection(section.id)}
            >
              <span
                className="side-icon"
                style={{ background: SECTION_COLORS[index % SECTION_COLORS.length] }}
                aria-hidden="true"
              >
                <Icon name={SECTION_ICONS[index % SECTION_ICONS.length]!} size={20} />
              </span>
              <span className="side-label">{section.name}</span>
              <span className="side-count">{count}</span>
            </button>
          );
        })}

        <form className="side-new" onSubmit={handleCreateSection}>
          <label>
            <span className="visually-hidden">New section name</span>
            <input
              name="name"
              type="text"
              maxLength={80}
              placeholder="Section name"
              value={newSectionName}
              onChange={(e) => setNewSectionName(e.target.value)}
            />
          </label>
          <button type="submit" disabled={sectionBusy || !newSectionName.trim()}>
            <Icon name="plus" size={18} />
            New section
          </button>
        </form>

        {isDemo ? (
          <p className="side-hint">Demo · saved in this browser</p>
        ) : firstVisit ? (
          <p className="side-hint">Group decks by class or unit here.</p>
        ) : null}

        <div className="side-spacer" />
        <a className="side-help" href="#how-it-works">
          <Icon name="help" size={20} />
          How it works
        </a>
        {!isDemo && (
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
        {firstVisit ? (
          <>
            <div className="hello">
              <span className="hello-mark" aria-hidden="true">
                <Icon name="wave" size={38} />
              </span>
              <div>
                <h1>Hi there! What are we teaching today?</h1>
                <p>Tell us the topic and we&apos;ll draft the slides, with sources on every one.</p>
              </div>
            </div>
            <BuildBox
              onDemoBuild={onDemoBuild}
              sections={sections}
              firstVisit
              selectedSection={currentSection?.id ?? null}
            />
          </>
        ) : (
          <>
            <header className="dash-header">
              <div className="dash-greeting">
                <h1>{teacherName ? `Welcome back, ${greetingName}` : "Your teaching workspace"}</h1>
                <p>
                  {plans.length} {plans.length === 1 ? "deck plan" : "deck plans"} ready to open, present, or export.
                </p>
              </div>
              <button
                type="button"
                className="button dash-new-btn"
                aria-expanded={composerOpen}
                onClick={() => setComposerOpen((open) => !open)}
              >
                <Icon name={composerOpen ? "x" : "plus"} size={18} />
                {composerOpen ? "Close builder" : "New deck"}
              </button>
            </header>

            {composerOpen ? (
              <div className="dash-composer">
                <BuildBox
                  onDemoBuild={async (form) => {
                    if (!onDemoBuild) return;
                    await onDemoBuild(form);
                    setComposerOpen(false);
                  }}
                  sections={sections}
                  firstVisit={false}
                  selectedSection={currentSection?.id ?? null}
                />
              </div>
            ) : null}
          </>
        )}

        {feedback ? (
          <p className="alert" role="alert">
            {feedback}
          </p>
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

        {!firstVisit ? (
          <section className="recent dash-decks" aria-labelledby="dash-decks-heading">
            <div className="dash-toolbar">
              <div className="dash-title-group">
                <h2 id="dash-decks-heading">{headingLabel}</h2>
                <span className="dash-count-pill">
                  {visible.length} {visible.length === 1 ? "item" : "items"}
                </span>
              </div>
              {plans.length > 1 ? (
                <div className="dash-search">
                  <Icon name="search" size={16} />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search decks by title..."
                    aria-label="Search decks by title"
                  />
                  {search ? (
                    <button
                      type="button"
                      className="dash-search-clear"
                      aria-label="Clear search"
                      onClick={() => setSearch("")}
                    >
                      <Icon name="x" size={14} />
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>

            {visible.length === 0 ? (
              <section className="panel quiet-empty dash-empty">
                <p>
                  {search.trim()
                    ? `No decks match "${search.trim()}".`
                    : sectionFilter === "unfiled"
                      ? "All of your decks are organized into sections."
                      : "Nothing in this section yet."}
                </p>
                <div className="dash-empty-actions">
                  {search.trim() ? (
                    <button type="button" className="button secondary" onClick={() => setSearch("")}>
                      Clear search
                    </button>
                  ) : (
                    <button type="button" className="button" onClick={() => setComposerOpen(true)}>
                      <Icon name="plus" size={16} />
                      New deck
                    </button>
                  )}
                </div>
              </section>
            ) : (
              <ul className="dash-grid">
                {visible.map((plan) => (
                  <DashboardCard
                    key={plan.id}
                    plan={plan}
                    sections={sections}
                    sectionName={sections.find((section) => section.id === plan.sectionId)?.name ?? ""}
                    isDemo={isDemo}
                    busy={busyPlanId === plan.id}
                    exportOpen={exportMenuPlanId === plan.id}
                    confirmDelete={confirmDeleteId === plan.id}
                    onToggleExport={() =>
                      setExportMenuPlanId((current) => (current === plan.id ? null : plan.id))
                    }
                    onRequestDelete={() => setConfirmDeleteId(plan.id)}
                    onCancelDelete={() => setConfirmDeleteId(null)}
                    onConfirmDelete={() => handleDeletePlan(plan.id)}
                    onMoveSection={(sectionId) => handleMoveSection(plan.id, sectionId)}
                    onExportPptx={(dayIndex) => handleExportPptx(plan, dayIndex)}
                    onOpen={(dayIndex, opts) => {
                      if (demoHandlers) {
                        demoHandlers.onOpenPlan(plan.id, dayIndex, opts);
                        return;
                      }
                      if (!dayIndex) {
                        router.push(`/plans/${plan.id}`);
                        return;
                      }
                      if (opts?.print) {
                        router.push(`/plans/${plan.id}/days/${dayIndex}/print`);
                        return;
                      }
                      if (opts?.present) {
                        router.push(`/plans/${plan.id}/days/${dayIndex}?present=1`);
                        return;
                      }
                      router.push(`/plans/${plan.id}/days/${dayIndex}`);
                    }}
                  />
                ))}
              </ul>
            )}
          </section>
        ) : null}

        <details className="how" id="how-it-works" open={firstVisit}>
          <summary>How it works</summary>
          <ol className="step-row">
            {(isDemo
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
      </div>
    </div>
  );
}

function DashboardCard({
  plan,
  sections,
  sectionName,
  isDemo,
  busy,
  exportOpen,
  confirmDelete,
  onToggleExport,
  onRequestDelete,
  onCancelDelete,
  onConfirmDelete,
  onMoveSection,
  onExportPptx,
  onOpen,
}: {
  plan: HomePlan;
  sections: HomeSection[];
  sectionName: string;
  isDemo: boolean;
  busy: boolean;
  exportOpen: boolean;
  confirmDelete: boolean;
  onToggleExport: () => void;
  onRequestDelete: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
  onMoveSection: (sectionId: string | null) => void;
  onExportPptx: (dayIndex: number) => void;
  onOpen: (dayIndex?: number, opts?: { present?: boolean; print?: boolean }) => void;
}) {
  const title = plan.title || "Untitled plan";
  const isWeek = plan.dayCount > 1;
  const firstWritten = plan.days[0];
  const hasWrittenDeck = Boolean(firstWritten);
  const slidesCount = totalSlides(plan);
  const primaryDay = firstWritten?.dayIndex;
  const coverTitle = firstWritten?.coverTitle || title;
  const coverSubtitle = firstWritten?.coverSubtitle || (isWeek ? `${plan.dayCount}-day lesson plan` : "");
  const badgeText = isWeek
    ? `Week · ${plan.dayCount} days`
    : slidesCount > 0
      ? `${slidesCount} ${slidesCount === 1 ? "slide" : "slides"}`
      : statusLabel(plan.status);

  return (
    <li className={isWeek ? "dash-card dash-card-week" : "dash-card"}>
      <button
        type="button"
        className="dash-cover-btn"
        onClick={() => onOpen(isWeek ? primaryDay : primaryDay)}
        aria-label={`Open ${title}`}
      >
        <DeckCover
          theme={firstWritten?.theme}
          title={coverTitle}
          subtitle={coverSubtitle}
          badge={badgeText}
        />
      </button>

      <div className="dash-card-body">
        <div className="dash-card-top">
          <div className="dash-badges">
            {sectionName ? (
              <span className="dash-badge section">
                <Icon name="folder" size={13} />
                {sectionName}
              </span>
            ) : (
              <span className="dash-badge muted">{isWeek ? "Week plan" : "Deck"}</span>
            )}
            {slidesCount > 0 ? (
              <span className="dash-meta-dot">
                {slidesCount} {slidesCount === 1 ? "slide" : "slides"}
              </span>
            ) : (
              <span className="dash-meta-dot">{statusLabel(plan.status)}</span>
            )}
          </div>
          <time className="dash-time" dateTime={plan.updatedAt}>
            {formatRelativeTime(plan.updatedAt)}
          </time>
        </div>

        <h3 className="dash-card-title">
          <button
            type="button"
            className="dash-title-link"
            onClick={() => onOpen(primaryDay)}
          >
            {title}
          </button>
        </h3>

        {isWeek ? (
          <div className="dash-week-days" aria-label="Days in this week plan">
            {Array.from({ length: plan.dayCount }, (_, index) => {
              const dayNum = index + 1;
              const written = plan.days.find((d) => d.dayIndex === dayNum);
              return written ? (
                <button
                  key={dayNum}
                  type="button"
                  className="dash-day-pill ready"
                  onClick={() => onOpen(dayNum)}
                  title={`Open Day ${dayNum}: ${written.title}`}
                >
                  <span className="dash-day-num">Day {dayNum}</span>
                  <span className="dash-day-name">{written.title}</span>
                  {written.slideCount ? (
                    <span className="dash-day-slides">{written.slideCount}</span>
                  ) : null}
                </button>
              ) : (
                <button
                  key={dayNum}
                  type="button"
                  className="dash-day-pill pending"
                  onClick={() => onOpen(undefined)}
                  title={`Open outline for Day ${dayNum}`}
                >
                  <span className="dash-day-num">Day {dayNum}</span>
                  <span className="dash-day-name">Draft outline</span>
                </button>
              );
            })}
          </div>
        ) : null}

        <div className="dash-card-actions">
          <button
            type="button"
            className="dash-btn primary"
            disabled={busy}
            onClick={() => onOpen(primaryDay)}
          >
            {hasWrittenDeck ? "Open" : "Open outline"}
          </button>

          {hasWrittenDeck && primaryDay ? (
            <button
              type="button"
              className="dash-btn"
              disabled={busy}
              onClick={() => onOpen(primaryDay, { present: true })}
              title="Open presenter mode"
            >
              <Icon name="play" size={14} />
              Present
            </button>
          ) : null}

          {hasWrittenDeck && primaryDay ? (
            <div className="dash-export-wrap" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className="dash-btn"
                disabled={busy}
                aria-expanded={exportOpen}
                aria-haspopup="menu"
                onClick={onToggleExport}
              >
                <Icon name="download" size={14} />
                Export
              </button>
              {exportOpen ? (
                <div className="dash-export-menu" role="menu">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => onExportPptx(primaryDay)}
                  >
                    <Icon name="slides" size={15} />
                    PowerPoint / Google Slides (.pptx)
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onToggleExport();
                      onOpen(primaryDay, { print: true });
                    }}
                  >
                    <Icon name="printer" size={15} />
                    {isDemo ? "Print / Save PDF" : "Export PDF"}
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="dash-card-footer">
          <label className="dash-move">
            <span className="visually-hidden">Move {title} to section</span>
            <Icon name="folder" size={14} />
            <select
              aria-label={`Move ${title} to section`}
              value={plan.sectionId ?? ""}
              disabled={busy}
              onChange={(e) => onMoveSection(e.target.value || null)}
            >
              <option value="">Unfiled</option>
              {sections.map((section) => (
                <option key={section.id} value={section.id}>
                  {section.name}
                </option>
              ))}
            </select>
          </label>

          {confirmDelete ? (
            <div className="dash-confirm" role="group" aria-label={`Confirm delete ${title}`}>
              <button
                type="button"
                className="dash-confirm-yes"
                disabled={busy}
                onClick={onConfirmDelete}
              >
                {busy ? "Deleting..." : "Confirm delete"}
              </button>
              <button
                type="button"
                className="dash-confirm-no"
                disabled={busy}
                onClick={onCancelDelete}
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="dash-delete-btn"
              disabled={busy}
              onClick={onRequestDelete}
              aria-label={`Delete ${title}`}
            >
              <Icon name="trash" size={14} />
              Delete
            </button>
          )}
        </div>
      </div>
    </li>
  );
}
