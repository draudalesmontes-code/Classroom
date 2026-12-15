"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { saveSlide } from "@/app/actions";
import { SampleBanner } from "@/components/sample-banner";
import { SlideFrame } from "@/components/slide-frame";

type Citation = {
  target: "title" | "bullet";
  targetIndex: number;
  chunkId: string;
  claim: string;
  label: string;
  href: string | null;
};

type Slide = {
  id: string;
  title: string;
  bullets: string[];
  notes: string;
  citations: Citation[];
};

export function DeckEditor({
  planId,
  planTitle,
  dayIndex,
  dayCount,
  deckTitle,
  slides,
  prevHref,
  nextHref,
  sample,
  model,
}: {
  planId: string;
  planTitle: string;
  dayIndex: number;
  dayCount: number;
  deckTitle: string;
  slides: Slide[];
  prevHref: string | null;
  nextHref: string | null;
  sample: boolean;
  model: string;
}) {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const [drafts, setDrafts] = useState(slides);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const slide = drafts[index];
  if (!slide) return <p>This deck has no slides.</p>;

  function update(patch: Partial<Slide>) {
    setDirty(true);
    setMessage(null);
    setDrafts((current) => current.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item)));
  }

  async function persist(current = slide): Promise<boolean> {
    if (!current) return false;
    setBusy(true);
    setError(null);
    const result = await saveSlide(planId, current.id, {
      title: current.title,
      bullets: current.bullets,
      notes: current.notes,
      citations: current.citations.map((citation) => ({
        target: citation.target,
        targetIndex: citation.targetIndex,
        chunkId: citation.chunkId,
        claim: citation.claim,
      })),
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return false;
    }
    setDirty(false);
    setMessage("Saved");
    router.refresh();
    return true;
  }

  async function select(next: number) {
    if (next === index) return;
    if (dirty) {
      const ok = await persist();
      if (!ok) return;
    }
    setIndex(next);
    setMessage(null);
  }

  const kicker = `Day ${dayIndex} of ${dayCount}`;
  return (
    <div>
      {sample ? <SampleBanner model={model} /> : null}
      <div className="deck-head">
        <div>
          <p className="fine">
            <Link href={`/plans/${planId}`}>{planTitle}</Link>
          </p>
          <h1>{deckTitle}</h1>
        </div>
        <div className="actions">
          {prevHref ? <Link className="button ghost" href={prevHref}>Previous day</Link> : <span className="button ghost" aria-disabled="true">Previous day</span>}
          {nextHref ? (
            <Link className="button ghost" href={nextHref} data-testid="next-day">
              Next day
            </Link>
          ) : (
            <span className="button ghost">Next day</span>
          )}
          <button
            className="button ghost"
            type="button"
            onClick={async () => {
              if (dirty) {
                const ok = await persist();
                if (!ok) return;
              }
              window.location.assign(`/api/plans/${planId}/days/${dayIndex}/pdf`);
            }}
          >
            Download PDF
          </button>
          <button
            className="button ghost"
            type="button"
            onClick={async () => {
              if (dirty) {
                const ok = await persist();
                if (!ok) return;
              }
              router.push(`/plans/${planId}/days/${dayIndex}/print`);
            }}
          >
            Print to PDF
          </button>
          <button
            className="button secondary"
            type="button"
            onClick={async () => {
              if (dirty) {
                const ok = await persist();
                if (!ok) return;
              }
              router.push(`/plans/${planId}/days/${dayIndex}/preview`);
            }}
          >
            Preview
          </button>
        </div>
      </div>
      <div className="deck-layout">
        <div className="rail" aria-label="Slides">
          {drafts.map((item, itemIndex) => (
            <button key={item.id} type="button" className={itemIndex === index ? "rail-item on" : "rail-item"} onClick={() => void select(itemIndex)}>
              <span>Slide {itemIndex + 1}</span>
              {item.title}
            </button>
          ))}
        </div>
        <div className="stack">
          <SlideFrame kicker={kicker} title={slide.title} bullets={slide.bullets} index={index} total={drafts.length} />
          <div className="actions">
            <button className="button ghost" type="button" disabled={index === 0} onClick={() => void select(index - 1)}>
              Previous slide
            </button>
            <button className="button ghost" type="button" disabled={index === drafts.length - 1} onClick={() => void select(index + 1)}>
              Next slide
            </button>
          </div>
        </div>
        <form
          className="editor-card"
          onSubmit={async (event) => {
            event.preventDefault();
            await persist();
          }}
        >
          <label>
            Slide title
            <input value={slide.title} onChange={(event) => update({ title: event.target.value })} data-testid="slide-title-input" />
          </label>
          <div className="stack">
            {slide.bullets.map((bullet, bulletIndex) => (
              <div key={`${slide.id}-${bulletIndex}`} className="bullet-row">
                <label>
                  Bullet {bulletIndex + 1}
                  <input
                    value={bullet}
                    onChange={(event) => {
                      const bullets = slide.bullets.slice();
                      bullets[bulletIndex] = event.target.value;
                      update({ bullets });
                    }}
                  />
                </label>
              </div>
            ))}
          </div>
          <label>
            Speaker notes
            <textarea value={slide.notes} onChange={(event) => update({ notes: event.target.value })} data-testid="speaker-notes" />
          </label>
          <section className="sources" data-testid="sources-panel">
            <h3>Sources</h3>
            {slide.citations.length === 0 ? <p className="fine">No sources are linked to this slide.</p> : null}
            {slide.citations.map((citation, citationIndex) => (
              <article key={`${citation.chunkId}-${citation.target}-${citation.targetIndex}-${citationIndex}`} className="source-card">
                <p className="cite-target">{citation.target === "title" ? "Slide title" : `Bullet ${citation.targetIndex + 1}`}</p>
                <p className="cite-claim">{citation.claim}</p>
                {citation.href ? (
                  <a href={citation.href} target="_blank" rel="noreferrer">
                    {citation.label}
                  </a>
                ) : (
                  <p>{citation.label}</p>
                )}
              </article>
            ))}
          </section>
          {error ? (
            <p className="alert" role="alert">
              {error}
            </p>
          ) : null}
          <div className="actions">
            <button className="button" type="submit" disabled={busy} data-testid="save-slide">
              {busy ? "Saving…" : "Save slide"}
            </button>
            {message ? <span data-testid="save-status">{message}</span> : null}
          </div>
        </form>
      </div>
    </div>
  );
}
