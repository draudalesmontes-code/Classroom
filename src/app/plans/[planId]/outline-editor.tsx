"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { approveOutlineAction, generateDay, saveOutlineAction } from "@/app/actions";
import { normalizeOutline, type OutlineInput } from "@/lib/forms";
import { Icon } from "@/components/icon";
import { SampleBanner } from "@/components/sample-banner";
import { GenerationProgress } from "@/components/generation-progress";

type Point = { key: string; text: string };
type Day = { key: string; title: string; objectives: string; points: Point[] };

export function OutlineEditor({
  planId,
  title,
  sources,
  onDemoSave,
  days,
  sample,
  model,
}: {
  planId: string;
  title: string;
  sources: string[];
  onDemoSave?: (outline: OutlineInput, approve: boolean) => Promise<void>;
  days: { title: string; objectives: string; points: string[] }[];
  sample: boolean;
  model: string;
}) {
  const router = useRouter();
  const [planTitle, setPlanTitle] = useState(title);
  const [draft, setDraft] = useState<Day[]>(() =>
    days.map((day, index) => ({
      key: `day-${index}`,
      title: day.title,
      objectives: day.objectives,
      points: day.points.map((point, pointIndex) => ({ key: `p-${index}-${pointIndex}`, text: point })),
    })),
  );
  const dayCount = draft.length;
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  function payload() {
    return {
      title: planTitle,
      days: draft.map((day) => ({
        title: day.title,
        objectives: day.objectives,
        points: day.points.map((point) => point.text),
      })),
    };
  }

  function updateDay(index: number, patch: Partial<Day>) {
    setDraft((current) => current.map((day, dayIndex) => (dayIndex === index ? { ...day, ...patch } : day)));
  }

  function moveDay(index: number, direction: -1 | 1) {
    setDraft((current) => {
      const next = current.slice();
      const target = index + direction;
      const item = next[index];
      const other = next[target];
      if (!item || !other) return current;
      next[index] = other;
      next[target] = item;
      return next;
    });
  }

  async function saveDemo(approve: boolean) {
    const result = normalizeOutline(payload());
    if (!result.ok) return setError(result.error);
    setBusy(approve ? "Writing your slides…" : "Saving…");
    setError(null);
    try {
      await onDemoSave?.(result.value, approve);
      setSaved("Outline saved for this visit.");
    } catch (caught) {
      setError(caught instanceof Error && caught.message ? caught.message : "Could not save this outline. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  async function approve() {
    if (onDemoSave) return saveDemo(true);
    setBusy("Saving the outline…");
    setError(null);
    const savedOutline = await approveOutlineAction(planId, payload());
    if (!savedOutline.ok) {
      setError(savedOutline.error);
      setBusy(null);
      return;
    }
    for (let day = 1; day <= dayCount; day += 1) {
      setBusy(`Writing your slides… Day ${day} of ${dayCount}…`);
      let retry = true;
      let done = false;
      for (let attempt = 0; attempt < 20 && !done; attempt += 1) {
        const result = await generateDay(planId, day, retry);
        retry = false;
        if (!result.ok) {
          setError(result.error);
          setBusy(null);
          router.refresh();
          return;
        }
        if (!result.pending) done = true;
        else await new Promise((resolve) => setTimeout(resolve, 2000));
      }
      if (!done) {
        setError(`Day ${day} is still being written. Open the plan again in a minute.`);
        setBusy(null);
        return;
      }
    }
    router.push(`/plans/${planId}`);
    router.refresh();
  }

  return (
    <div className="outline" aria-busy={!!busy}>
      {sample ? <SampleBanner model={model} /> : null}
      <div className="page-head">
        <div>
          <h1>Outline</h1>
          <p className="lede">Edit the days, then approve them. Homeroom writes one deck per day.</p>
        </div>
      </div>
      <div className="outline-sources">
        <Icon name="book" size={18} />
        <strong>Sources read</strong>
        {sources.map((source, i) => (
          <span className="pill" key={i}>
            {source}
          </span>
        ))}
      </div>
      <fieldset className="outline-fields" disabled={!!busy} onChange={() => setSaved(null)}>
        <label>
          Plan title
          <input type="text" value={planTitle} onChange={(event) => setPlanTitle(event.target.value)} maxLength={140} />
        </label>
        {draft.map((day, index) => (
          <section key={day.key} className="day-card">
            <div className="day-card-top">
              <div className="day-number">{index + 1}</div>
              <strong>
                Day {index + 1} of {dayCount}
              </strong>
              {draft.length > 1 ? (
                <>
                <button
                  className="icon-button move-up"
                  type="button"
                  aria-label={`Move day ${index + 1} up`}
                  disabled={index === 0}
                  onClick={() => moveDay(index, -1)}
                >
                  <Icon name="chevron" />
                </button>
                <button
                  className="icon-button"
                  type="button"
                  aria-label={`Move day ${index + 1} down`}
                  disabled={index === draft.length - 1}
                  onClick={() => moveDay(index, 1)}
                >
                  <Icon name="chevron" />
                </button>
                </>
              ) : null}
              {draft.length > 1 ? (
                <button
                  type="button"
                  className="icon-button remove-day"
                  aria-label={`Remove day ${index + 1}`}
                  onClick={() => setDraft(draft.filter((item) => item.key !== day.key))}
                >
                  <Icon name="x" size={16} /> Remove day
                </button>
              ) : null}
            </div>
            <label>
              Day title
              <input
                type="text"
                maxLength={140}
                value={day.title}
                aria-label={`Day ${index + 1} title`}
                onChange={(event) => updateDay(index, { title: event.target.value })}
              />
            </label>
            <label>
              Summary of what this day covers
              <textarea
                maxLength={800}
                value={day.objectives}
                aria-label={`Day ${index + 1} objectives`}
                onChange={(event) => updateDay(index, { objectives: event.target.value })}
              />
            </label>
            <p className="mini-deck-label">Planned slides</p>
            <div className="mini-deck" aria-label={`Day ${index + 1} slide preview`}>
              {previewSlides(day).map((slide, slideIndex, all) => (
                <div key={slideIndex} className={slideIndex === 0 ? "mini-slide is-cover" : "mini-slide"}>
                  <span className="mini-slide-kicker">
                    {"Slide " + (slideIndex + 1) + (slideIndex === 0 ? " · Cover" : slideIndex === all.length - 1 ? " · Wrap-up" : "")}
                  </span>
                  <span className="mini-slide-heading">{slide.heading}</span>
                  {slide.body ? <span className="mini-slide-body">{slide.body}</span> : null}
                </div>
              ))}
            </div>
          </section>
        ))}
        <button
          className="button secondary"
          type="button"
          disabled={dayCount >= 5 || !!busy}
          onClick={() =>
            setDraft([
              ...draft,
              {
                key: crypto.randomUUID(),
                title: "",
                objectives: "",
                points: ["Introduce the idea", "Guided practice", "Check for understanding"].map((text) => ({
                  key: crypto.randomUUID(),
                  text,
                })),
              },
            ])
          }
        >
          <Icon name="plus" size={18} /> Add day
        </button>
      </fieldset>
      {error ? (
        <p className="alert" role="alert">
          {error}
        </p>
      ) : null}
      {busy?.startsWith("Writing your slides") ? (
        <GenerationProgress
          label={"Writing your slides (" + dayCount + (dayCount === 1 ? " day" : " days") + ")…"}
          estimateSeconds={25 * dayCount}
          overtimeLabel="Almost done—wrapping up your slides…"
        />
      ) : null}
      <div className="actions" aria-live="polite">
        <button
          className="button secondary"
          type="button"
          disabled={Boolean(busy)}
          onClick={async () => {
            if (onDemoSave) return saveDemo(false);
            setBusy("Saving…");
            setError(null);
            const result = await saveOutlineAction(planId, payload());
            setBusy(null);
            if (!result.ok) setError(result.error);
            else setSaved("Outline saved.");
          }}
        >
          Save outline
        </button>
        <button
          className="button"
          type="button"
          disabled={Boolean(busy)}
          onClick={() => void approve()}
          data-testid="approve-outline"
        >
          {busy ?? "Approve and write the decks"}
        </button>
        {saved ? <span>{saved}</span> : null}
      </div>
    </div>
  );
}

function move<T>(items: T[], index: number, direction: -1 | 1): T[] {
  const next = items.slice();
  const item = next[index];
  const other = next[index + direction];
  if (!item || !other) return items;
  next[index] = other;
  next[index + direction] = item;
  return next;
}

type PreviewSlide = { heading: string; body: string };

function splitPoint(text: string): PreviewSlide {
  const match = text.match(/^([\s\S]+?[.!?])\s+([\s\S]+)$/);
  if (!match) return { heading: text, body: "" };
  return { heading: match[1].trim(), body: match[2].trim() };
}

function previewSlides(day: Day): PreviewSlide[] {
  const points = day.points.map((point) => point.text.trim()).filter(Boolean);
  return [
    { heading: day.title.trim() || "Title slide", body: "Opening title & lesson hook" },
    ...points.slice(0, 3).map(splitPoint),
    { heading: "Check for understanding", body: "Quick class wrap-up and exit check" },
  ];
}
