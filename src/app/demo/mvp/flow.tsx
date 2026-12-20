"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { DeckEditor } from "@/app/plans/[planId]/days/[day]/deck-editor";
import { requestedSlides } from "@/lib/lesson-context";
import { OutlineEditor } from "@/app/plans/[planId]/outline-editor";
import { HomeScreen } from "@/components/home-screen";
import { MONTHLY_IMAGES } from "@/lib/editor/images";
import type { EditorDeck } from "@/lib/editor/types";
import { lessonContextToPrompt } from "@/lib/lesson-context";
import { buildSample, writeSample, type DemoPlan } from "./actions";

function navigate(day: number) {
  window.history.pushState(null, "", day ? `?step=editor&day=${day}` : "?step=outline");
  window.scrollTo(0, 0);
}

export function DemoFlow() {
  const params = useSearchParams();
  const step = params.get("step");
  const [sample, setSample] = useState<DemoPlan | null>(null);
  const [decks, setDecks] = useState<EditorDeck[]>([]);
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
