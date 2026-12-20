"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { ContextApi } from "@/app/plans/[planId]/days/[day]/context-drawer";
import { DeckEditor } from "@/app/plans/[planId]/days/[day]/deck-editor";
import { OutlineEditor } from "@/app/plans/[planId]/outline-editor";
import { HomeScreen } from "@/components/home-screen";
import type { SectionFilter } from "@/lib/dashboard";
import {
  createDemoSection,
  createStoredDemoPlan,
  deleteDemoPlan,
  demoPlanToHomePlan,
  emptyWorkspace,
  loadDemoWorkspace,
  moveDemoPlanToSection,
  saveDemoWorkspace,
  updateDemoPlanDeck,
  upsertDemoPlan,
  type DemoWorkspace,
  type StoredDemoPlan,
} from "@/lib/demo-storage";
import {
  addContextSource,
  cleanNotes,
  removeContextSource,
  type ContextState,
} from "@/lib/editor/context-files";
import { MONTHLY_IMAGES } from "@/lib/editor/images";
import type { EditorDeck } from "@/lib/editor/types";
import { lessonContextToPrompt, requestedSlides } from "@/lib/lesson-context";
import { addDemoContext, buildSample, regenerateDemo, writeSample, type DemoPlan } from "./actions";

function pushUrl(url: string) {
  window.history.pushState(null, "", url);
  window.scrollTo(0, 0);
}

function filenameFrom(res: Response) {
  const m = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "");
  return m?.[1] ?? "homeroom-deck.pptx";
}

export function DemoFlow() {
  const params = useSearchParams();
  const step = params.get("step");
  const planParam = params.get("plan");
  const dayParam = Number(params.get("day")) || 1;
  const presentParam = params.get("present") === "1";
  const printParam = params.get("print") === "1";
  const sectionParam = params.get("section");
  const newParam = params.get("new") === "1";

  const [workspace, setWorkspace] = useState<DemoWorkspace>(emptyWorkspace);
  const [hydrated, setHydrated] = useState(false);
  const [activePlanId, setActivePlanId] = useState<string | null>(planParam);
  const [activeSection, setActiveSection] = useState<SectionFilter>(sectionParam ?? "all");

  const workspaceRef = useRef(workspace);
  workspaceRef.current = workspace;

  const commitWorkspace = useCallback((updater: (current: DemoWorkspace) => DemoWorkspace) => {
    setWorkspace((current) => {
      const next = updater(current);
      workspaceRef.current = next;
      saveDemoWorkspace(next);
      return next;
    });
  }, []);

  useEffect(() => {
    const loaded = loadDemoWorkspace();
    workspaceRef.current = loaded;
    setWorkspace(loaded);
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (planParam) setActivePlanId(planParam);
  }, [planParam]);

  useEffect(() => {
    setActiveSection(sectionParam ?? "all");
  }, [sectionParam]);

  const currentStored: StoredDemoPlan | null = useMemo(() => {
    const id = planParam ?? activePlanId;
    if (!id) return null;
    return workspace.plans.find((p) => p.id === id) ?? null;
  }, [workspace.plans, planParam, activePlanId]);

  const currentStoredRef = useRef(currentStored);
  currentStoredRef.current = currentStored;

  const navigatePlan = useCallback(
    (
      planId: string,
      day?: number,
      opts?: { present?: boolean; print?: boolean },
    ) => {
      setActivePlanId(planId);
      if (!day) {
        pushUrl(`?plan=${encodeURIComponent(planId)}&step=outline`);
        return;
      }
      const query = new URLSearchParams({
        plan: planId,
        step: "editor",
        day: String(day),
      });
      if (opts?.present) query.set("present", "1");
      if (opts?.print) query.set("print", "1");
      pushUrl(`?${query.toString()}`);
    },
    [],
  );

  const goHome = useCallback((opts?: { openComposer?: boolean }) => {
    setActivePlanId(null);
    if (opts?.openComposer) {
      pushUrl("/demo/mvp?new=1");
      return;
    }
    pushUrl("/demo/mvp");
  }, []);

  const contextApi = useMemo<ContextApi>(() => {
    const current = (): StoredDemoPlan => {
      if (!currentStoredRef.current) throw new Error("Build a lesson first.");
      return currentStoredRef.current;
    };
    const stateOf = (plan: DemoPlan): ContextState => ({
      sources: plan.contextSources,
      chunks: plan.chunks,
      documentImages: plan.documentImages,
      notes: plan.context.priorKnowledge ?? "",
    });
    const update = (stored: StoredDemoPlan, state: ContextState): DemoPlan => {
      const nextPlan: DemoPlan = {
        ...stored.plan,
        contextSources: state.sources,
        chunks: state.chunks,
        documentImages: state.documentImages,
        sources: state.sources.length ? state.sources.map((source) => source.title) : ["Teacher prompt"],
        context: { ...stored.plan.context, priorKnowledge: state.notes || null },
      };
      const updatedStored: StoredDemoPlan = {
        ...stored,
        plan: nextPlan,
        updatedAt: new Date().toISOString(),
      };
      currentStoredRef.current = updatedStored;
      commitWorkspace((ws) => upsertDemoPlan(ws, updatedStored));
      return nextPlan;
    };
    return {
      async load() {
        const stored = current();
        return { sources: stored.plan.contextSources, notes: stored.plan.context.priorKnowledge ?? "" };
      },
      async add(form) {
        const result = await addDemoContext(form);
        if (!result.ok) throw new Error(result.error);
        const stored = current();
        update(stored, addContextSource(stateOf(stored.plan), result.value));
        return { source: result.value.source, documentImages: result.value.documentImages };
      },
      async remove(id) {
        const stored = current();
        update(stored, removeContextSource(stateOf(stored.plan), id));
      },
      async saveNotes(notes) {
        const stored = current();
        update(stored, { ...stateOf(stored.plan), notes: cleanNotes(notes) });
      },
      async regenerate(outline, notes) {
        const stored = current();
        const plan = stored.plan;
        const days = plan.outline.days;
        const day = days[dayParam - 1];
        const result = await regenerateDemo({
          outline,
          notes,
          context: plan.context,
          chunks: plan.chunks,
          dayIndex: dayParam,
          dayCount: Math.max(1, days.length),
          day: day ? { title: day.title, objectives: day.objectives, points: day.points } : null,
          otherDayTitles: days.filter((item) => item !== day).map((item) => item.title),
        });
        if (!result.ok) throw new Error(result.error);
        return result.value;
      },
    };
  }, [dayParam, commitWorkspace]);

  const homePlans = useMemo(
    () => workspace.plans.map(demoPlanToHomePlan),
    [workspace.plans],
  );
  const homeSections = useMemo(
    () => workspace.sections.map((section) => ({ id: section.id, name: section.name })),
    [workspace.sections],
  );

  if (hydrated && currentStored && step === "editor" && currentStored.decks.length > 0) {
    const day = currentStored.decks[dayParam - 1] ? dayParam : 1;
    const deck = currentStored.decks[day - 1]!;
    return (
      <DeckEditor
        key={`${currentStored.id}:${deck.id}:${presentParam ? "p" : ""}${printParam ? "r" : ""}`}
        initial={deck}
        seeded
        left={MONTHLY_IMAGES}
        initialPresent={presentParam}
        initialPrint={printParam}
        context={lessonContextToPrompt(currentStored.plan.context)}
        documentImages={currentStored.plan.documentImages}
        contextApi={contextApi}
        demo={{
          day,
          dayCount: currentStored.decks.length,
          navigate: (nextDay) => navigatePlan(currentStored.id, nextDay || undefined),
          onHome: () => goHome(),
          onNewDeck: () => goHome({ openComposer: true }),
          store: {
            load: () => {
              const live = workspaceRef.current.plans.find((p) => p.id === currentStored.id);
              return live?.decks[day - 1] ?? deck;
            },
            async save(next: EditorDeck) {
              commitWorkspace((ws) => updateDemoPlanDeck(ws, currentStored.id, next));
              return true;
            },
          },
        }}
      />
    );
  }

  if (hydrated && currentStored && (step === "outline" || step === "editor")) {
    const sample = currentStored.plan;
    return (
      <main className="content">
        <nav className="actions">
          <a
            href="/demo/mvp"
            onClick={(e) => {
              e.preventDefault();
              goHome();
            }}
          >
            Back to all decks
          </a>
          {currentStored.decks.length > 0 && (
            <button
              type="button"
              className="text-button"
              onClick={() => navigatePlan(currentStored.id, 1)}
            >
              Return to decks
            </button>
          )}
        </nav>
        <OutlineEditor
          planId={currentStored.id}
          {...sample.outline}
          sample={false}
          model=""
          sources={sample.sources}
          defaultSlides={requestedSlides(sample.context) ?? 12}
          allowAddDay={(sample.context.dayCount ?? sample.outline.days.length) > 1}
          onDemoSave={async (outline, approve) => {
            const context = { ...sample.context, dayCount: outline.days.length };
            const updatedPlan: DemoPlan = { ...sample, outline, context };
            if (approve) {
              const result = await writeSample(outline, context, sample.chunks);
              if (!result.ok) throw new Error(result.error);
              const nextStored: StoredDemoPlan = {
                ...currentStored,
                title: outline.title.trim() || currentStored.title,
                dayCount: Math.max(1, outline.days.length),
                status: "ready",
                updatedAt: new Date().toISOString(),
                plan: updatedPlan,
                decks: result.value,
              };
              commitWorkspace((ws) => upsertDemoPlan(ws, nextStored));
              navigatePlan(currentStored.id, 1);
            } else {
              const nextStored: StoredDemoPlan = {
                ...currentStored,
                title: outline.title.trim() || currentStored.title,
                dayCount: Math.max(1, outline.days.length),
                updatedAt: new Date().toISOString(),
                plan: updatedPlan,
              };
              commitWorkspace((ws) => upsertDemoPlan(ws, nextStored));
            }
          }}
        />
      </main>
    );
  }

  return (
    <HomeScreen
      plans={homePlans}
      sections={homeSections}
      jobs={[]}
      activeSection={activeSection === "all" ? null : activeSection}
      notice={null}
      teacherName=""
      initialComposerOpen={newParam}
      onDemoBuild={async (form) => {
        const result = await buildSample(form);
        if (!result.ok) throw new Error(result.error);
        const rawSection = String(form.get("sectionId") ?? "").trim();
        const sectionId =
          rawSection && workspaceRef.current.sections.some((s) => s.id === rawSection)
            ? rawSection
            : null;
        const stored = createStoredDemoPlan({
          plan: result.value,
          decks: [],
          sectionId,
        });
        commitWorkspace((ws) => upsertDemoPlan(ws, stored));
        navigatePlan(stored.id);
      }}
      demoHandlers={{
        onOpenPlan: (planId, dayIndex, opts) => {
          navigatePlan(planId, dayIndex, opts);
        },
        onDeletePlan: (planId) => {
          commitWorkspace((ws) => deleteDemoPlan(ws, planId));
        },
        onMovePlan: (planId, sectionId) => {
          commitWorkspace((ws) => moveDemoPlanToSection(ws, planId, sectionId));
        },
        onCreateSection: (name) => {
          const res = createDemoSection(workspaceRef.current, name);
          if (!res.ok) return res;
          commitWorkspace(() => res.workspace);
          return { ok: true, section: { id: res.section.id, name: res.section.name } };
        },
        onSelectSection: (section) => {
          setActiveSection(section);
          if (section === "all") {
            pushUrl("/demo/mvp");
          } else {
            pushUrl(`/demo/mvp?section=${encodeURIComponent(section)}`);
          }
        },
        onExportPptx: async (planId, dayIndex) => {
          const stored = workspaceRef.current.plans.find((p) => p.id === planId);
          const deck = stored?.decks[dayIndex - 1];
          if (!deck) throw new Error("Deck not found.");
          const res = await fetch("/api/demo/pptx", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(deck),
          });
          if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "Download failed");
          if (!res.headers.get("content-type")?.includes("presentationml")) {
            throw new Error("The server did not return a PowerPoint file.");
          }
          const url = URL.createObjectURL(await res.blob());
          const a = document.createElement("a");
          a.href = url;
          a.download = filenameFrom(res);
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 10_000);
        },
      }}
    />
  );
}
