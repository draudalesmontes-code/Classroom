"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { approveOutlineAction, generateDay, saveOutlineAction } from "@/app/actions";
import { normalizeOutline, type OutlineInput } from "@/lib/forms";
import { Icon } from "@/components/icon";
import { SampleBanner } from "@/components/sample-banner";
import { GenerationProgress } from "@/components/generation-progress";
import { SLIDE_COUNT, clampSlideCount } from "@/lib/lesson-context";

type Point = { key: string; text: string };
type Day = { key: string; title: string; objectives: string; points: Point[]; slideCount: number };

export function OutlineEditor({
  planId,
  title,
  sources,
  onDemoSave,
  days,
  sample,
  model,
  defaultSlides = 12,
  allowAddDay = days.length > 1,
}: {
  planId: string;
  title: string;
  sources: string[];
  onDemoSave?: (outline: OutlineInput, approve: boolean) => Promise<void>;
  days: { title: string; objectives: string; points: string[]; slideCount?: number }[];
  sample: boolean;
  model: string;
  /** Starting slide count per day, from class length (about 1 slide per 3:45). */
  defaultSlides?: number;
  /** Hide "Add day" when single-deck (1-day) generation was selected. */
  allowAddDay?: boolean;
}) {
  const startSlides = clampSlideCount(defaultSlides) ?? 12;
  const router = useRouter();
  const [planTitle, setPlanTitle] = useState(title);
  const [draft, setDraft] = useState<Day[]>(() =>
    days.map((day, index) => ({
      key: `day-${index}`,
      title: day.title,
      objectives: day.objectives,
      points: day.points.map((point, pointIndex) => ({ key: `p-${index}-${pointIndex}`, text: point })),
      slideCount: clampSlideCount(day.slideCount) ?? startSlides,
    })),
  );
  const dayCount = draft.length;
  const totalSlides = draft.reduce((sum, day) => sum + day.slideCount, 0);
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
        slideCount: day.slideCount,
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
        const result = await generateDay(planId, day, retry, draft[day - 1]?.slideCount);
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
            <div className="day-plan">
              <div className="day-topics">
                <p className="day-topics-label">Topics covered</p>
                {topics(day).length ? (
                  <ul className="day-topics-list" aria-label={`Day ${index + 1} topics covered`}>
                    {topics(day).map((topic, topicIndex) => (
                      <li key={topicIndex}>{topic}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="day-topics-empty">Topics appear here once the outline is drafted.</p>
                )}
              </div>
              <div className="slide-stepper" role="group" aria-label={`Day ${index + 1} slide count`}>
                <button
                  type="button"
                  className="stepper-button"
                  aria-label={`Remove a slide from Day ${index + 1}`}
                  disabled={day.slideCount <= SLIDE_COUNT.min}
                  onClick={() => updateDay(index, { slideCount: Math.max(SLIDE_COUNT.min, day.slideCount - 1) })}
                >
                  −
                </button>
                <output className="stepper-value" aria-live="polite">
                  <strong>{day.slideCount}</strong> slides
                </output>
                <button
                  type="button"
                  className="stepper-button"
                  aria-label={`Add a slide to Day ${index + 1}`}
                  disabled={day.slideCount >= SLIDE_COUNT.max}
                  onClick={() => updateDay(index, { slideCount: Math.min(SLIDE_COUNT.max, day.slideCount + 1) })}
                >
                  +
                </button>
              </div>
            </div>
          </section>
        ))}
        {allowAddDay ? (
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
                  slideCount: startSlides,
                },
              ])
            }
          >
            <Icon name="plus" size={18} /> Add day
          </button>
        ) : null}
      </fieldset>
      {error ? (
        <p className="alert" role="alert">
          {error}
        </p>
      ) : null}
      {busy?.startsWith("Writing your slides") ? (
        <GenerationProgress
          label={"Writing your slides (" + dayCount + (dayCount === 1 ? " day" : " days") + ")…"}
          estimateSeconds={Math.max(20, Math.round(totalSlides * 2.5))}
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
        <span className="slide-total">{totalSlides} slides total</span>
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

/** The day's outline points as a short list of topics (first sentence of each point). */
function topics(day: Day): string[] {
  return day.points
    .map((point) => point.text.trim())
    .filter(Boolean)
    .map((text) => text.match(/^[\s\S]+?[.!?](?=\s|$)/)?.[0].trim() ?? text);
}
