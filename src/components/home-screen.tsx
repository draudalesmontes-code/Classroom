"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { createSectionClient, movePlanSection, removePlan } from "@/app/actions";
import { signOut } from "@/app/login/actions";
import { BuildBox } from "@/components/build-box";
import { DeckCover } from "@/components/deck-cover";
import { GenerationStages } from "@/components/generation-stages";
import { Icon } from "@/components/icon";
import { SlidesImportNote } from "@/components/slides-import-note";
import {
  countBySection,
  filterPlans,
  formatRelativeTime,
  recentPlans,
  sectionDotColor,
  STARTER_SECTION_SUGGESTIONS,
  totalSlides,
  type HomeDeck,
  type HomePlan,
  type HomeSection,
  type SectionFilter,
} from "@/lib/dashboard";
import { resolveTheme } from "@/lib/editor/themes";
import { describeStages } from "@/lib/home";
import { statusLabel } from "@/lib/labels";

export type { HomeDeck, HomePlan, HomeSection };

const STEPS = [
  "Bring a link or a PDF you already teach from.",
  "Read the outline and change it before anything is locked in.",
  "Open each day's deck, then teach from the slides.",
];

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
  const [composerSectionId, setComposerSectionId] = useState<string | null>(null);
  const [creatingSection, setCreatingSection] = useState(false);
  const [newSectionName, setNewSectionName] = useState("");
  const [sectionBusy, setSectionBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(notice);
  const [exportMenuPlanId, setExportMenuPlanId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyPlanId, setBusyPlanId] = useState<string | null>(null);
  const [showSlidesTip, setShowSlidesTip] = useState(false);

  const newSectionInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setSectionFilter(activeSection ?? "all");
  }, [activeSection]);

  useEffect(() => {
    if (notice) setFeedback(notice);
  }, [notice]);

  useEffect(() => {
    if (creatingSection) {
      requestAnimationFrame(() => newSectionInputRef.current?.focus());
    }
  }, [creatingSection]);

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
  const recent = useMemo(() => recentPlans(plans, 4), [plans]);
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

  function openSectionCreator() {
    setCreatingSection(true);
    requestAnimationFrame(() => newSectionInputRef.current?.focus());
  }

  function openNewDeck(targetSectionId?: string | null) {
    const resolved = targetSectionId !== undefined ? targetSectionId : (currentSection?.id ?? null);
    setComposerSectionId(resolved);
    if (!firstVisit) {
      setComposerOpen(true);
    }
    requestAnimationFrame(() => {
      const topic = document.getElementById("topic");
      if (topic instanceof HTMLElement) {
        topic.scrollIntoView({ behavior: "smooth", block: "center" });
        topic.focus();
      }
    });
  }

  function openPlan(plan: HomePlan, dayIndex?: number, opts?: { present?: boolean; print?: boolean }) {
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
  }

  async function createSectionByName(rawName: string) {
    const trimmed = rawName.trim();
    if (!trimmed || sectionBusy) return;
    setSectionBusy(true);
    setFeedback(null);
    try {
      if (demoHandlers) {
        const res = demoHandlers.onCreateSection(trimmed);
        if (!res.ok) {
          setFeedback(res.error);
        } else {
          setNewSectionName("");
          setCreatingSection(false);
          selectSection(res.section.id);
        }
      } else {
        const res = await createSectionClient(trimmed);
        if (!res.ok) {
          setFeedback(res.error);
        } else {
          setNewSectionName("");
          setCreatingSection(false);
          router.push(`/?section=${encodeURIComponent(res.section.id)}`);
          router.refresh();
        }
      }
    } finally {
      setSectionBusy(false);
    }
  }

  async function handleCreateSection(event: React.FormEvent) {
    event.preventDefault();
    await createSectionByName(newSectionName);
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
      setShowSlidesTip(true);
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

  const activeBuildSection = composerSectionId ?? currentSection?.id ?? null;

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
          className="side-new-deck"
          onClick={() => openNewDeck(currentSection?.id ?? null)}
        >
          <Icon name="plus" size={18} color="var(--sn-primaryink)" />
          New deck
        </button>

        <button
          type="button"
          className="side-link side-button"
          aria-current={sectionFilter === "all" ? "page" : undefined}
          onClick={() => selectSection("all")}
        >
          <span className="side-icon" aria-hidden="true">
            <Icon name="home" size={20} />
          </span>
          <span className="side-label">All decks</span>
          <span className="side-count">{counts.all}</span>
        </button>

        <button
          type="button"
          className="side-link side-button"
          aria-current={sectionFilter === "unfiled" ? "page" : undefined}
          onClick={() => selectSection("unfiled")}
        >
          <span className="side-icon" aria-hidden="true">
            <Icon name="folder" size={20} />
          </span>
          <span className="side-label">Unfiled</span>
          <span className="side-count">{counts.unfiled}</span>
        </button>

        {recent.length > 0 ? (
          <div className="side-recent" aria-label="Recent decks">
            <p className="side-kicker">Recent</p>
            <ul className="side-recent-list">
              {recent.map((plan) => (
                <li key={plan.id}>
                  <button
                    type="button"
                    className="side-recent-item"
                    onClick={() => openPlan(plan, plan.days[0]?.dayIndex)}
                    title={plan.title || "Untitled deck"}
                  >
                    <Icon name="slides" size={14} />
                    <span className="side-label">{plan.title || "Untitled deck"}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="side-kicker-row">
          <p className="side-kicker">My sections</p>
          <button
            type="button"
            className="side-new-trigger"
            onClick={openSectionCreator}
            aria-expanded={creatingSection}
          >
            <Icon name="plus" size={14} />
            New
          </button>
        </div>

        {creatingSection ? (
          <form className="side-inline-create" onSubmit={handleCreateSection}>
            <label className="visually-hidden" htmlFor="new-section-inline">
              New section name
            </label>
            <input
              ref={newSectionInputRef}
              id="new-section-inline"
              name="name"
              type="text"
              maxLength={80}
              placeholder="e.g. Period 1, Biology..."
              value={newSectionName}
              disabled={sectionBusy}
              onChange={(e) => setNewSectionName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.preventDefault();
                  setCreatingSection(false);
                  setNewSectionName("");
                }
              }}
            />
            <div className="side-inline-actions">
              <button
                type="submit"
                className="side-inline-save"
                disabled={sectionBusy || !newSectionName.trim()}
              >
                {sectionBusy ? "Adding..." : "Add"}
              </button>
              <button
                type="button"
                className="side-inline-cancel"
                onClick={() => {
                  setCreatingSection(false);
                  setNewSectionName("");
                }}
              >
                Cancel
              </button>
            </div>
          </form>
        ) : null}

        {sections.length === 0 ? (
          <div className="side-empty-sections">
            <p className="side-empty-copy">No sections yet &mdash; group by class or unit.</p>
            {!creatingSection ? (
              <button type="button" className="side-empty-cta" onClick={openSectionCreator}>
                <Icon name="plus" size={14} />
                Create first section
              </button>
            ) : null}
          </div>
        ) : (
          sections.map((section, index) => {
            const count = counts.bySection[section.id] ?? 0;
            const dotColor = sectionDotColor(section.id, index);
            return (
              <button
                key={section.id}
                type="button"
                className="side-link side-button side-section-btn"
                aria-current={sectionFilter === section.id ? "page" : undefined}
                onClick={() => selectSection(section.id)}
              >
                <span
                  className="side-dot"
                  style={{ background: dotColor }}
                  aria-hidden="true"
                />
                <span className="side-label">{section.name}</span>
                <span className="side-count">{count}</span>
              </button>
            );
          })
        )}

        {isDemo ? <p className="side-hint">Demo &middot; saved in this browser</p> : null}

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
        {currentSection ? (
          <nav className="dash-breadcrumb" aria-label="Section breadcrumb">
            <div className="dash-breadcrumb-trail">
              <button
                type="button"
                className="dash-breadcrumb-back"
                onClick={() => selectSection("all")}
              >
                All decks
              </button>
              <span className="dash-breadcrumb-sep" aria-hidden="true">/</span>
              <span className="dash-breadcrumb-current">
                <span
                  className="side-dot"
                  style={{ background: sectionDotColor(currentSection.id) }}
                  aria-hidden="true"
                />
                {currentSection.name}
              </span>
            </div>
            <button
              type="button"
              className="button secondary dash-breadcrumb-new"
              onClick={() => openNewDeck(currentSection.id)}
            >
              <Icon name="plus" size={16} />
              New deck in {currentSection.name}
            </button>
          </nav>
        ) : null}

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
              selectedSection={activeBuildSection}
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
                onClick={() => {
                  setComposerSectionId(currentSection?.id ?? null);
                  setComposerOpen((open) => !open);
                }}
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
                  selectedSection={activeBuildSection}
                />
              </div>
            ) : null}
          </>
        )}

        <section className="sections-strip" aria-labelledby="your-sections-heading">
          <div className="sections-strip-head">
            <h2 id="your-sections-heading">Your sections</h2>
            <span className="dash-count-pill">
              {sections.length} {sections.length === 1 ? "section" : "sections"}
            </span>
          </div>

          {sections.length === 0 ? (
            <div className="sections-empty-row">
              <button
                type="button"
                className="section-new-tile"
                onClick={openSectionCreator}
              >
                <span className="section-new-tile-icon" aria-hidden="true">
                  <Icon name="plus" size={18} />
                </span>
                <span className="section-new-tile-label">New section</span>
              </button>
              <div className="section-starters">
                <span className="section-starters-label">Quick start:</span>
                {STARTER_SECTION_SUGGESTIONS.map((name) => (
                  <button
                    key={name}
                    type="button"
                    className="section-starter-pill"
                    disabled={sectionBusy}
                    onClick={() => createSectionByName(name)}
                  >
                    <Icon name="plus" size={13} />
                    {name}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="sections-grid">
              {sections.map((section, index) => {
                const sectionPlans = plans.filter((p) => p.sectionId === section.id);
                const count = counts.bySection[section.id] ?? 0;
                const dotColor = sectionDotColor(section.id, index);
                const active = sectionFilter === section.id;
                const previewThemes = sectionPlans
                  .slice(0, 3)
                  .map((p) => resolveTheme(p.days[0]?.theme));

                return (
                  <button
                    key={section.id}
                    type="button"
                    className={"section-card" + (active ? " active" : "")}
                    aria-pressed={active}
                    onClick={() => selectSection(active ? "all" : section.id)}
                  >
                    <div className="section-card-top">
                      <span
                        className="side-dot"
                        style={{ background: dotColor }}
                        aria-hidden="true"
                      />
                      <span className="section-card-name">{section.name}</span>
                    </div>
                    <div className="section-card-bars" aria-hidden="true">
                      {previewThemes.length > 0
                        ? previewThemes.map((spec, idx) => (
                            <span
                              key={idx}
                              className="section-card-bar"
                              style={{
                                background: spec.surface,
                                borderColor: spec.border,
                              }}
                            >
                              <span
                                className="section-card-bar-accent"
                                style={{ background: spec.accent }}
                              />
                            </span>
                          ))
                        : [0, 1, 2].map((idx) => (
                            <span key={idx} className="section-card-bar placeholder" />
                          ))}
                    </div>
                    <span className="section-card-count">
                      {count} {count === 1 ? "deck" : "decks"}
                    </span>
                  </button>
                );
              })}

              <button
                type="button"
                className="section-new-tile"
                onClick={openSectionCreator}
              >
                <span className="section-new-tile-icon" aria-hidden="true">
                  <Icon name="plus" size={18} />
                </span>
                <span className="section-new-tile-label">New section</span>
              </button>
            </div>
          )}
        </section>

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
                    <button
                      type="button"
                      className="button"
                      onClick={() => openNewDeck(currentSection?.id ?? null)}
                    >
                      <Icon name="plus" size={16} />
                      {currentSection ? `New deck in ${currentSection.name}` : "New deck"}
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
                    onOpen={(dayIndex, opts) => openPlan(plan, dayIndex, opts)}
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

      <SlidesImportNote open={showSlidesTip} onDismiss={() => setShowSlidesTip(false)} />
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
  const firstDay = plan.days[0];
  const slides = totalSlides(plan);
  const title = plan.title || "Untitled plan";
  const coverTitle = firstDay?.coverTitle || title;
  const coverSubtitle = firstDay?.coverSubtitle || (plan.days.length > 1 ? `${plan.days.length}-day lesson unit` : "");
  const badge =
    plan.days.length > 1
      ? `${plan.days.length} days`
      : slides > 0
        ? `${slides} slides`
        : statusLabel(plan.status);

  return (
    <li className="dash-card">
      <button
        type="button"
        className="dash-cover-btn"
        onClick={() => onOpen(firstDay?.dayIndex)}
        aria-label={`Open ${title}`}
      >
        <DeckCover
          theme={firstDay?.theme}
          title={coverTitle}
          subtitle={coverSubtitle}
          badge={badge}
        />
      </button>

      <div className="dash-card-body">
        <div className="dash-card-top">
          <div className="dash-card-meta">
            <span className={`dash-status status-${plan.status}`}>{statusLabel(plan.status)}</span>
            {sectionName ? <span className="dash-pill">{sectionName}</span> : null}
            {plan.sourceCount > 0 ? (
              <span className="dash-meta-item">
                {plan.sourceCount} {plan.sourceCount === 1 ? "source" : "sources"}
              </span>
            ) : null}
          </div>
          <span className="dash-time" title={plan.updatedAt}>
            {formatRelativeTime(plan.updatedAt)}
          </span>
        </div>

        <h3 className="dash-card-title">
          <button
            type="button"
            className="dash-title-link"
            onClick={() => onOpen(firstDay?.dayIndex)}
          >
            {title}
          </button>
        </h3>

        {plan.days.length > 1 ? (
          <div className="dash-days" role="list" aria-label={`Days in ${title}`}>
            {plan.days.map((day) => (
              <button
                key={day.dayIndex}
                type="button"
                className="dash-day-chip"
                onClick={() => onOpen(day.dayIndex)}
              >
                <span className="dash-day-num">Day {day.dayIndex}</span>
                <span className="dash-day-title">{day.title}</span>
                {day.slideCount ? <span className="dash-day-slides">{day.slideCount}</span> : null}
              </button>
            ))}
          </div>
        ) : (
          <p className="dash-card-sub">
            {firstDay
              ? `${firstDay.slideCount ?? 0} slides · Ready to edit or teach`
              : "Outline saved · Open to review and generate slides"}
          </p>
        )}

        <div className="dash-card-actions">
          <button
            type="button"
            className="dash-action-primary"
            disabled={busy}
            onClick={() => onOpen(firstDay?.dayIndex)}
          >
            <Icon name={firstDay ? "pencil" : "book"} size={15} />
            {firstDay ? "Edit" : "Review outline"}
          </button>

          {firstDay ? (
            <button
              type="button"
              className="dash-action-btn"
              disabled={busy}
              onClick={() => onOpen(firstDay.dayIndex, { present: true })}
            >
              <Icon name="play" size={15} />
              Present
            </button>
          ) : null}

          {firstDay ? (
            <div className="dash-export-wrap" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className="dash-action-btn"
                aria-expanded={exportOpen}
                aria-haspopup="menu"
                disabled={busy}
                onClick={onToggleExport}
              >
                <Icon name="download" size={15} />
                Export
              </button>
              {exportOpen ? (
                <div className="dash-export-menu" role="menu">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => onExportPptx(firstDay.dayIndex)}
                  >
                    <Icon name="slides" size={15} />
                    Export for Google Slides (.pptx)
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onToggleExport();
                      if (isDemo) {
                        onOpen(firstDay.dayIndex, { print: true });
                      } else {
                        window.location.href = `/api/plans/${plan.id}/days/${firstDay.dayIndex}/pdf`;
                      }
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
