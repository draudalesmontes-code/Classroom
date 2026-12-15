"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { buildBlank, createPlan, trySampleLesson } from "@/app/actions";
import { GenerationStages } from "@/components/generation-stages";
import { pendingStages } from "@/lib/home";

export function BuildBox({
  sections,
  firstVisit,
  selectedSection,
}: {
  sections: { id: string; name: string }[];
  firstVisit: boolean;
  selectedSection: string | null;
}) {
  const router = useRouter();
  const filesRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<"deck" | "week">("deck");
  const [days, setDays] = useState(5);
  const [fileNames, setFileNames] = useState<string[]>([]);
  const [pending, setPending] = useState<"ai" | "blank" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const dayCount = mode === "deck" ? 1 : days;

  return (
    <section className="build-box">
      <div className="segment" role="radiogroup" aria-label="One deck or a week">
        <label>
          <input type="radio" name="span" value="deck" checked={mode === "deck"} onChange={() => setMode("deck")} />
          <span>One deck</span>
        </label>
        <label>
          <input type="radio" name="span" value="week" checked={mode === "week"} onChange={() => setMode("week")} />
          <span>A week</span>
        </label>
      </div>
      <form
        className="stack"
        onSubmit={async (event) => {
          event.preventDefault();
          setPending("ai");
          setError(null);
          const result = await createPlan(new FormData(event.currentTarget));
          if (!result.ok) {
            setError(result.error);
            setPending(null);
            return;
          }
          router.push(`/plans/${result.planId}`);
        }}
      >
        <input type="hidden" name="days" value={dayCount} />
        <input type="hidden" name="kind" value={mode} />
        <label className="build-label" htmlFor="teaching">
          What are you teaching?
        </label>
        <div className="teach-row">
          <textarea
            id="teaching"
            name="teaching"
            placeholder="Links and PDFs are welcome"
            maxLength={4000}
          />
          <button className="icon-button" type="button" aria-label="Attach a PDF or text file" onClick={() => filesRef.current?.click()}>
            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M8 12.5 14.2 6.3a3 3 0 0 1 4.2 4.2l-7.4 7.4a4.5 4.5 0 0 1-6.4-6.4l6.8-6.8"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
          </button>
          <input
            ref={filesRef}
            className="visually-hidden"
            type="file"
            name="files"
            accept=".pdf,.txt,application/pdf,text/plain"
            multiple
            onChange={(event) => setFileNames(Array.from(event.target.files ?? []).map((file) => file.name))}
          />
        </div>
        {fileNames.length > 0 ? <p className="fine">Attached: {fileNames.join(", ")}</p> : null}
        {mode === "week" ? (
          <fieldset>
            <legend>How many days? Up to 5 decks.</legend>
            <div className="day-picker">
              {[1, 2, 3, 4, 5].map((day) => (
                <label key={day} className="day-choice">
                  <input
                    type="radio"
                    name="day-choice"
                    value={day}
                    checked={days === day}
                    onChange={() => setDays(day)}
                    aria-label={day === 1 ? "1 day" : `${day} days`}
                  />
                  <span>{day}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ) : (
          <p className="fine">One deck, one day.</p>
        )}
        <div className="build-actions">
          <label className="save-to">
            Save to
            <select name="sectionId" defaultValue={selectedSection ?? ""}>
              <option value="">No section</option>
              {sections.map((section) => (
                <option key={section.id} value={section.id}>
                  {section.name}
                </option>
              ))}
            </select>
          </label>
          <button className="button" type="submit" disabled={pending !== null}>
            {pending === "ai" ? "Reading sources…" : mode === "week" ? "Build my week" : "Build my deck"}
          </button>
          <button
            className="button secondary"
            type="button"
            disabled={pending !== null}
            onClick={async (event) => {
              const form = event.currentTarget.form;
              if (!form) return;
              setPending("blank");
              setError(null);
              const result = await buildBlank(new FormData(form));
              if (!result.ok) {
                setError(result.error);
                setPending(null);
                return;
              }
              router.push(result.href);
            }}
          >
            {pending === "blank" ? "Creating…" : "Build it myself"}
          </button>
          {firstVisit ? (
            <button className="button secondary" type="submit" form="sample-lesson" disabled={pending !== null}>
              Try a sample lesson
            </button>
          ) : null}
        </div>
        {error ? (
          <p className="alert" role="alert">
            {error}
          </p>
        ) : null}
        {pending === "ai" ? <GenerationStages stages={pendingStages(dayCount)} /> : null}
      </form>
      {firstVisit ? (
        <form id="sample-lesson" action={trySampleLesson} />
      ) : null}
    </section>
  );
}
