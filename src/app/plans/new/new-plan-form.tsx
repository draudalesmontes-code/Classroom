"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Icon } from "@/components/icon";
import { createPlan } from "@/app/actions";

export function NewPlanForm({ mode, model }: { mode: "openai" | "sample" | "codex-local"; model: string }) {
  const router = useRouter();
  const styleRef = useRef<HTMLInputElement>(null);
  const [styleFile, setStyleFile] = useState<File | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      className="stack panel"
      onSubmit={async (event) => {
        event.preventDefault();
        setPending(true);
        setError(null);
        const data = new FormData(event.currentTarget);
        data.delete("styleSample");
        if (styleFile) data.set("styleSample", styleFile);
        const result = await createPlan(data);
        if (!result.ok) {
          setError(result.error);
          setPending(false);
          return;
        }
        router.push(`/plans/${result.planId}`);
      }}
    >
      <label>
        Plan title
        <input type="text" name="title" placeholder="Topic or lesson title" maxLength={140} />
      </label>
      <fieldset className="stack">
        <legend>Public pages</legend>
        <p className="fine">Paste up to three links. Homeroom reads only the page you give it.</p>
        <label>
          Link 1
          <input type="url" name="url1" placeholder="https://" data-testid="link-1" />
        </label>
        <label>
          Link 2
          <input type="url" name="url2" placeholder="https://" />
        </label>
        <label>
          Link 3
          <input type="url" name="url3" placeholder="https://" />
        </label>
      </fieldset>
      <label>
        PDF or text files
        <input type="file" name="files" accept=".pdf,.txt,application/pdf,text/plain" multiple />
        <span className="fine">Up to two files. PDF text is extracted. Plain text should be a .txt file.</span>
      </label>
      <section className="attach-docs style-sample" aria-labelledby="new-plan-style-title">
        <h3 id="new-plan-style-title" className="attach-docs-title">Teaching style sample (optional)</h3>
        <div className="attach-docs-row">
          <button
            className="attach-docs-button"
            type="button"
            onClick={() => styleRef.current?.click()}
          >
            <Icon name="upload" size={18} />
            {styleFile ? "Replace .pptx or .pdf" : "Upload .pptx or .pdf"}
          </button>
        </div>
        <input
          ref={styleRef}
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
      <fieldset>
        <legend>How many days?</legend>
        <div className="day-picker">
          {[1, 2, 3, 4, 5].map((day) => (
            <label key={day} className="day-choice">
              <input
                type="radio"
                name="days"
                value={day}
                defaultChecked={day === 1}
                aria-label={day === 1 ? "1 day" : `${day} days`}
              />
              <span>{day}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <p className="fine">
        {mode === "codex-local" ? "Homeroom drafts with the local Codex CLI." : mode === "openai"
          ? `Homeroom sends the page text to OpenAI (${model}) to draft the outline and decks.`
          : "No OpenAI key is set, so Homeroom arranges a sample outline from the page text on this server."}
      </p>
      {error ? (
        <p className="alert" role="alert">
          {error}
        </p>
      ) : null}
      <button className="button" type="submit" disabled={pending} data-testid="draft-outline">
        {pending ? "Drafting your outline…" : "Draft the outline"}
      </button>
    </form>
  );
}
