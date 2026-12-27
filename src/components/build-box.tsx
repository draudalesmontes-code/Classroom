"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { buildBlank, createPlan, trySampleLesson } from "@/app/actions";
import { GenerationStages } from "@/components/generation-stages";
import { GenerationProgress } from "@/components/generation-progress";
import { Icon } from "@/components/icon";
import { LessonFields } from "@/components/lesson-fields";
import { pendingStages } from "@/lib/home";

export function BuildBox({
  sections,
  firstVisit,
  selectedSection,
  onDemoBuild,
}: {
  sections: { id: string; name: string }[];
  firstVisit: boolean;
  selectedSection: string | null;
  onDemoBuild?: (form: FormData) => Promise<void>;
}) {
  const router = useRouter();
  const filesRef = useRef<HTMLInputElement>(null);
  const styleFileRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<"deck" | "week">("deck");
  const [days, setDays] = useState(5);
  const [teaching, setTeaching] = useState("");
  const [sectionId, setSectionId] = useState(selectedSection ?? "");
  useEffect(() => {
    setSectionId(selectedSection ?? "");
  }, [selectedSection]);
  const [files, setFiles] = useState<File[]>([]);
  const [styleFile, setStyleFile] = useState<File | null>(null);
  const [more, setMore] = useState(false);
  const [manual, setManual] = useState(false);
  const [moreMinutes, setMoreMinutes] = useState<number | null>(null);
  const [contextMinutes, setContextMinutes] = useState<number | null>(null);
  const [pending, setPending] = useState<"ai" | "blank" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const dayCount = mode === "deck" ? 1 : days;
  const startLabel = mode === "week" ? "Start my blank week" : "Start my blank deck";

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
        id="build-lesson"
        className="stack"
        onSubmit={async (event) => {
          event.preventDefault();
          setManual(false);
          if (!teaching.trim() && !files.length) {
            setError("Enter a topic, paste a link or attach a file.");
            return;
          }
          setPending("ai");
          setError(null);
          if (onDemoBuild) {
            const form = withFiles(new FormData(event.currentTarget), files, styleFile);
            try {
              await onDemoBuild(form);
            } catch (caught) {
              setError(caught instanceof Error && caught.message ? caught.message : "Could not draft your outline. Please try again.");
              setPending(null);
            }
            return;
          }
          const result = await createPlan(withFiles(new FormData(event.currentTarget), files, styleFile));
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
            placeholder="What are you teaching today? e.g. Causes of World War I, Fractions for 4th grade..."
            maxLength={4000}
            value={teaching}
            onChange={(event) => setTeaching(event.target.value)}
          />
        </div>
        <section className="attach-docs" aria-labelledby="attach-docs-title">
          <h3 id="attach-docs-title" className="attach-docs-title">Attach documents for context</h3>
          <div className="attach-docs-row">
            <button className="attach-docs-button" type="button" disabled={files.length >= MAX_FILES} onClick={() => filesRef.current?.click()}>
              <Icon name="clip" size={18} />
              Attach PDF or text files
            </button>
          </div>
          <input
            ref={filesRef}
            className="visually-hidden"
            type="file"
            name="files"
            accept=".pdf,.txt,application/pdf,text/plain"
            multiple
            onChange={(event) => {
              const picked = Array.from(event.target.files ?? []);
              event.target.value = "";
              setFiles((current) => {
                const merged = [...current];
                for (const file of picked) {
                  if (!merged.some((f) => f.name === file.name && f.size === file.size)) merged.push(file);
                }
                return merged.slice(0, MAX_FILES);
              });
            }}
          />
          <p className="attach-docs-help">Optional · up to 2 PDF or .txt files, or paste https:// links in your topic</p>
          {files.length > 0 ? (
            <ul className="attach-docs-list">
              {files.map((file, fileIndex) => (
                <li key={file.name + ":" + file.size} className="attach-docs-chip">
                  <span className="attach-docs-name">{file.name}</span>
                  <button
                    type="button"
                    className="attach-docs-remove"
                    aria-label={"Remove " + file.name}
                    onClick={() => setFiles((current) => current.filter((_, i) => i !== fileIndex))}
                  >
                    <Icon name="x" size={14} /> Remove
                  </button>
                </li>
              ))}
              {files.length >= 2 ? (
                <li>
                  <button type="button" className="attach-docs-clear" onClick={() => setFiles([])}>
                    Clear all
                  </button>
                </li>
              ) : null}
            </ul>
          ) : null}
        </section>
        <section className="attach-docs style-sample" aria-labelledby="style-sample-title">
          <h3 id="style-sample-title" className="attach-docs-title">Teaching style sample (optional)</h3>
          <div className="attach-docs-row">
            <button
              className="attach-docs-button"
              type="button"
              onClick={() => styleFileRef.current?.click()}
            >
              <Icon name="upload" size={18} />
              {styleFile ? "Replace .pptx or .pdf" : "Upload .pptx or .pdf"}
            </button>
          </div>
          <input
            ref={styleFileRef}
            className="visually-hidden"
            type="file"
            name="styleSample"
            accept=".pptx,.pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/pdf"
            onChange={(event) => {
              const picked = event.target.files?.[0] ?? null;
              event.target.value = "";
              if (picked) setStyleFile(picked);
            }}
          />
          <p className="attach-docs-help">
            Upload a PowerPoint (.pptx) or PDF of your own slides so Homeroom matches your pacing, tone, and structure.
          </p>
          {styleFile ? (
            <ul className="attach-docs-list">
              <li className="attach-docs-chip">
                <span className="attach-docs-name">{styleFile.name}</span>
                <button
                  type="button"
                  className="attach-docs-remove"
                  aria-label={"Remove " + styleFile.name}
                  onClick={() => setStyleFile(null)}
                >
                  <Icon name="x" size={14} /> Remove
                </button>
              </li>
            </ul>
          ) : null}
        </section>
        {mode === "week" ? (
          <fieldset>
            <legend>How many days?</legend>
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
              <span className="fine">Up to 5 decks, one per school day</span>
            </div>
          </fieldset>
        ) : null}
        <div className="build-actions">
          <label className="save-to" htmlFor="section-id">
            Save to section
            <select
              id="section-id"
              name="sectionId"
              value={sectionId}
              onChange={(event) => setSectionId(event.target.value)}
            >
              <option value="">No section yet</option>
              {sections.map((section) => (
                <option key={section.id} value={section.id}>
                  {section.name}
                </option>
              ))}
            </select>
          </label>
          <div className="build-buttons">
            <button className="button" type="submit" disabled={pending !== null}>
              <Icon name="spark" size={20} color="var(--sn-primaryink)" />
              {pending === "ai" ? "Drafting your outline…" : mode === "week" ? "Build my week" : "Build my deck"}
            </button>
            {!onDemoBuild && (
              <button
                className="button secondary"
                type="button"
                aria-expanded={manual}
                disabled={pending !== null}
                onClick={() => setManual((open) => !open)}
              >
                <Icon name="pencil" size={19} />
                Build it myself
              </button>
            )}
          </div>
        </div>
        {!onDemoBuild && (
          <p className="myself-note">
            Prefer to plan it yourself? <strong>Build it myself</strong> opens{" "}
            {mode === "week" ? "a blank week you fill in day by day" : "a blank deck you fill in slide by slide"}.
          </p>
        )}
        {error && !manual ? (
          <p className="alert" role="alert">
            {error}
          </p>
        ) : null}
        {pending === "ai" ? (
          <>
            <GenerationProgress label="Drafting your outline…" estimateSeconds={20} overtimeLabel="Almost done—wrapping up your outline…" />
            <GenerationStages stages={pendingStages(dayCount)} />
          </>
        ) : null}
        <div>
          <button className="more-toggle" type="button" aria-expanded={more} onClick={() => setMore((open) => !open)}>
            <span className={more ? "chevron open" : "chevron"}>
              <Icon name="chevron" size={18} />
            </span>
            More options
          </button>
          <div className="more-panel" hidden={!more}>
            <LessonFields
              idPrefix="more"
              namePrefix="more"
              variant="more"
              week={mode === "week"}
              days={days}
              onDays={setDays}
              minutes={moreMinutes}
              onMinutes={setMoreMinutes}
            />
          </div>
        </div>
      </form>
      {manual ? (
        <form
          className="context-panel"
          aria-label="Lesson context"
          onSubmit={async (event) => {
            event.preventDefault();
            const form = event.currentTarget;
            const submitter = (event.nativeEvent as SubmitEvent).submitter;
            setPending("blank");
            setError(null);
            const data = new FormData(form);
            if (submitter instanceof HTMLButtonElement && submitter.name === "skip") data.set("skip", "1");
            const result = await buildBlank(data);
            if (!result.ok) {
              setError(result.error);
              setPending(null);
              return;
            }
            router.push(result.href);
          }}
        >
          <input type="hidden" name="days" value={dayCount} />
          <input type="hidden" name="kind" value={mode} />
          <input type="hidden" name="sectionId" value={sectionId} />
          <input type="hidden" name="teaching" value={teaching} />
          <div className="context-head">
            <div>
              <h2>
                <Icon name="pencil" size={20} />
                Lesson context
                <span className="optional">optional</span>
              </h2>
              <p>Add context now so AI help later fits your lesson. You'll build the slides yourself.</p>
            </div>
            <button
              className="icon-quiet"
              type="button"
              aria-label="Close lesson context"
              onClick={() => setManual(false)}
            >
              <Icon name="x" size={20} />
            </button>
          </div>
          <LessonFields
            idPrefix="context"
            variant="context"
            week={mode === "week"}
            days={days}
            onDays={setDays}
            minutes={contextMinutes}
            onMinutes={setContextMinutes}
          />
          {error ? (
            <p className="alert" role="alert">
              {error}
            </p>
          ) : null}
          <div className="context-actions">
            <button className="button ghost" type="submit" name="skip" value="1" disabled={pending !== null}>
              Skip
            </button>
            <button className="button" type="submit" disabled={pending !== null}>
              {pending === "blank" ? "Creating…" : startLabel}
              <Icon name="arrow" size={17} color="var(--sn-primaryink)" />
            </button>
          </div>
        </form>
      ) : null}
      {firstVisit && !onDemoBuild ? (
        <div className="sample-row">
          {(
            <form id="sample-lesson" action={trySampleLesson}>
              <button className="button secondary" type="submit" disabled={pending !== null}>
                Try a sample lesson
              </button>
            </form>
          )}
          <p className="fine">Explore a finished three-day plan.</p>
        </div>
      ) : null}
    </section>
  );
}

const MAX_FILES = 2;

function withFiles(form: FormData, files: File[], styleFile: File | null = null): FormData {
  form.delete("files");
  for (const file of files) form.append("files", file);
  form.delete("styleSample");
  if (styleFile) form.set("styleSample", styleFile);
  return form;
}
