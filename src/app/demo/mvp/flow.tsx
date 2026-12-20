"use client";

import { useMemo, useRef, useState } from "react";
import type { ContextApi } from "@/app/plans/[planId]/days/[day]/context-drawer";
import { addContextSource, cleanNotes, removeContextSource, type ContextState } from "@/lib/editor/context-files";
import { useSearchParams } from "next/navigation";
import { DeckEditor } from "@/app/plans/[planId]/days/[day]/deck-editor";
import { requestedSlides } from "@/lib/lesson-context";
import { OutlineEditor } from "@/app/plans/[planId]/outline-editor";
import { HomeScreen } from "@/components/home-screen";
import { MONTHLY_IMAGES } from "@/lib/editor/images";
import type { EditorDeck } from "@/lib/editor/types";
import { lessonContextToPrompt } from "@/lib/lesson-context";
import { addDemoContext, buildSample, regenerateDemo, writeSample, type DemoPlan } from "./actions";

function navigate(day: number) {
  window.history.pushState(null, "", day ? `?step=editor&day=${day}` : "?step=outline");
  window.scrollTo(0, 0);
}

export function DemoFlow() {
  const params = useSearchParams();
  const step = params.get("step");
  const [sample, setSample] = useState<DemoPlan | null>(null);
  const [decks, setDecks] = useState<EditorDeck[]>([]);
  const latest = useRef(sample);
  latest.current = sample;
  const dayParam = Number(params.get("day")) || 1;
  const contextApi = useMemo<ContextApi>(() => {
    const current = () => {
      if (!latest.current) throw new Error("Build a lesson first.");
      return latest.current;
    };
    const stateOf = (plan: DemoPlan): ContextState => ({
      sources: plan.contextSources,
      chunks: plan.chunks,
      documentImages: plan.documentImages,
      notes: plan.context.priorKnowledge ?? "",
    });
    const update = (plan: DemoPlan, state: ContextState): DemoPlan => {
      const next = {
        ...plan,
        contextSources: state.sources,
        chunks: state.chunks,
        documentImages: state.documentImages,
        sources: state.sources.length ? state.sources.map((source) => source.title) : ["Teacher prompt"],
        context: { ...plan.context, priorKnowledge: state.notes || null },
      };
      latest.current = next;
      setSample(next);
      return next;
    };
    return {
      async load() {
        const plan = current();
        return { sources: plan.contextSources, notes: plan.context.priorKnowledge ?? "" };
      },
      async add(form) {
        const result = await addDemoContext(form);
        if (!result.ok) throw new Error(result.error);
        const plan = current();
        update(plan, addContextSource(stateOf(plan), result.value));
        return { source: result.value.source, documentImages: result.value.documentImages };
      },
      async remove(id) {
        const plan = current();
        update(plan, removeContextSource(stateOf(plan), id));
      },
      async saveNotes(notes) {
        const plan = current();
        update(plan, { ...stateOf(plan), notes: cleanNotes(notes) });
      },
      async regenerate(outline, notes) {
        const plan = current();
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
  }, [dayParam]);
  if (!sample || (step !== "outline" && step !== "editor")) {
    return (
      <HomeScreen
        plans={[]}
        sections={[]}
        jobs={[]}
        activeSection={null}
        notice={null}
        teacherName=""
        onDemoBuild={async (form) => {
          const result = await buildSample(form);
          if (!result.ok) throw new Error(result.error);
          setSample(result.value);
          setDecks([]);
          navigate(0);
        }}
      />
    );
  }
  if (step === "editor" && decks.length) {
    const day = decks[Number(params.get("day")) - 1] ? Number(params.get("day")) : 1;
    const deck = decks[day - 1];
    return (
      <DeckEditor
        key={deck.id}
        initial={deck}
        seeded
        left={MONTHLY_IMAGES}
        context={lessonContextToPrompt(sample.context)}
        documentImages={sample.documentImages}
        contextApi={contextApi}
        demo={{
          day,
          dayCount: decks.length,
          navigate,
          store: {
            load: () => deck,
            async save(next) {
              setDecks((current) => current.map((item) => (item.id === next.id ? next : item)));
              return true;
            },
          },
        }}
      />
    );
  }
  return (
    <main className="content">
      <nav className="actions">
        <a href="/demo/mvp">Back to home</a>
        {!!decks.length && (
          <button className="text-button" onClick={() => navigate(1)}>
            Return to decks
          </button>
        )}
      </nav>
      <OutlineEditor
        planId="demo"
        {...sample.outline}
        sample={false}
        model=""
        sources={sample.sources}
        defaultSlides={requestedSlides(sample.context) ?? 12}
        allowAddDay={(sample.context.dayCount ?? sample.outline.days.length) > 1}
        onDemoSave={async (outline, approve) => {
          const context = { ...sample.context, dayCount: outline.days.length };
          setSample({ ...sample, outline, context });
          if (approve) {
            const result = await writeSample(outline, context, sample.chunks);
            if (!result.ok) throw new Error(result.error);
            setDecks(result.value);
            navigate(1);
          }
        }}
      />
    </main>
  );
}
