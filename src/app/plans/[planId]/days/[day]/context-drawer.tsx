"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icon";
import { GenerationProgress } from "@/components/generation-progress";
import {
  MAX_CONTEXT_NOTES,
  MAX_CONTEXT_SOURCES,
  cleanNotes,
  deckOutline,
  regenerationPlan,
  type ContextSource,
  type DeckOutline,
  type RegeneratedSlide,
} from "@/lib/editor/context-files";
import type { DocumentImage, EditorDeck } from "@/lib/editor/types";
import {
  addContextSourceAction,
  loadContextFiles,
  regenerateDay,
  removeContextSourceAction,
  saveContextNotes,
  type Route,
} from "./editor-actions";

/** Where Context & files reads and writes: the plan in Supabase, or the demo's in-memory lesson. */
export type ContextApi = {
  load(): Promise<{ sources: ContextSource[]; notes: string }>;
  add(form: FormData): Promise<{ source: ContextSource; documentImages: DocumentImage[] }>;
  remove(id: string): Promise<void>;
  saveNotes(notes: string): Promise<void>;
  regenerate(outline: DeckOutline, notes: string): Promise<RegeneratedSlide[]>;
};

function unwrap<T>(result: { ok: true; value: T } | { ok: false; error: string }): T {
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

export function routeContextApi(route: Route): ContextApi {
  const target = { planId: route.planId, day: route.day };
  return {
    load: async () => unwrap(await loadContextFiles(target)),
    add: async (form) => unwrap(await addContextSourceAction(target, form)),
    remove: async (id) => void unwrap(await removeContextSourceAction(target, id)),
    saveNotes: async (notes) => void unwrap(await saveContextNotes(target, notes)),
    regenerate: async (outline, notes) => unwrap(await regenerateDay(target, outline, notes)),
  };
}

const message = (error: unknown) => (error instanceof Error && error.message ? error.message : "Something went wrong. Try again.");

type Props = {
  open: boolean;
  api: ContextApi;
  deck: EditorDeck;
  summary: string;
  /** Bumped by the header Regenerate button so the drawer focuses its confirm button. */
  focusKey: number;
  onClose(): void;
  onBusy(busy: boolean): void;
  onApply(slides: RegeneratedSlide[]): void;
  onImagesAdded(images: DocumentImage[]): void;
  onSourceRemoved(source: ContextSource): void;
};

export function ContextDrawer({ open, api, deck, summary, focusKey, onClose, onBusy, onApply, onImagesAdded, onSourceRemoved }: Props) {
  const [sources, setSources] = useState<ContextSource[]>([]);
  const [notes, setNotes] = useState("");
  const [savedNotes, setSavedNotes] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [working, setWorking] = useState<string>();
  const [regenerating, setRegenerating] = useState<number>();
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [link, setLink] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const regenButton = useRef<HTMLButtonElement>(null);
  const plan = regenerationPlan(deck);

  useEffect(() => {
    if (!open || loaded) return;
    let live = true;
    api
      .load()
      .then((value) => {
        if (!live) return;
        setSources(value.sources);
        setNotes(value.notes);
        setSavedNotes(value.notes);
        setLoaded(true);
      })
      .catch((err) => live && setError(message(err)));
    return () => {
      live = false;
    };
  }, [open, loaded, api]);

  useEffect(() => {
    if (open && focusKey) regenButton.current?.focus();
  }, [open, focusKey]);

  async function persistNotes() {
    const clean = cleanNotes(notes);
    if (clean === savedNotes) return clean;
    await api.saveNotes(clean);
    setSavedNotes(clean);
    return clean;
  }

  async function run(label: string, task: () => Promise<void>) {
    setWorking(label);
    setError("");
    setDone("");
    try {
      await task();
    } catch (err) {
      setError(message(err));
    } finally {
      setWorking(undefined);
    }
  }

  function addFile(file: File | undefined) {
    if (!file) return;
    const form = new FormData();
    form.set("file", file);
    void run("Reading " + file.name + "…", async () => {
      const added = await api.add(form);
      setSources((current) => [...current, added.source]);
      if (added.documentImages.length) onImagesAdded(added.documentImages);
      setDone(
        added.documentImages.length
          ? `Added ${added.source.title}. ${added.documentImages.length} image${added.documentImages.length === 1 ? " is" : "s are"} now in Add image, From documents.`
          : `Added ${added.source.title}.`,
      );
    }).finally(() => {
      if (fileInput.current) fileInput.current.value = "";
    });
  }

  function addLink() {
    const url = link.trim();
    if (!/^https:\/\/\S+$/i.test(url)) {
      setError("Links need to start with https://");
      return;
    }
    const form = new FormData();
    form.set("url", url);
    void run("Reading link…", async () => {
      const added = await api.add(form);
      setSources((current) => [...current, added.source]);
      setLink("");
      setDone(`Added ${added.source.title}.`);
    });
  }

  function remove(source: ContextSource) {
    void run("Removing " + source.title + "…", async () => {
      await api.remove(source.id);
      setSources((current) => current.filter((item) => item.id !== source.id));
      onSourceRemoved(source);
      setDone(`Removed ${source.title}. Regenerate to update unlocked slides.`);
    });
  }

  async function regenerate() {
    if (plan.blocked || regenerating) return;
    const count = plan.unlocked;
    setRegenerating(Math.round(12 + count * 3));
    onBusy(true);
    setError("");
    setDone("");
    try {
      const clean = await persistNotes();
      const slides = await api.regenerate(deckOutline(deck), clean);
      onApply(slides);
      setDone(`Regenerated ${Math.min(slides.length, count)} unlocked slide${count === 1 ? "" : "s"}. Use Undo to go back to the previous version.`);
    } catch (err) {
      setError(message(err));
    } finally {
      setRegenerating(undefined);
      onBusy(false);
    }
  }

  const busy = Boolean(working || regenerating);
  return (
    <div hidden={!open}>
      <div className="dialog-backdrop" aria-hidden="true" onMouseDown={(e) => { e.stopPropagation(); onClose(); }} />
      <aside
        className="dialog context-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="context-drawer-title"
        aria-busy={busy}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="drawer-head">
          <h2 id="context-drawer-title">
            <Icon name="folder" size={18} />
            Context &amp; files
          </h2>
          <button type="button" className="icon-button" aria-label="Close Context & files" onClick={onClose}>
            <Icon name="x" size={18} />
          </button>
        </div>

        <section className="regen-box">
          <p className={plan.blocked ? "will-edit blocked" : "will-edit"}>
            <strong>Will edit</strong>
            {plan.summary}
          </p>
          {regenerating ? (
            <GenerationProgress label={`Regenerating ${plan.unlocked} unlocked slides…`} estimateSeconds={regenerating} />
          ) : (
            <button ref={regenButton} type="button" className="primary" disabled={plan.blocked || busy} onClick={() => void regenerate()}>
              <Icon name="refresh" size={16} />
              Regenerate unlocked slides
            </button>
          )}
        </section>

        {error && <p className="drawer-error" role="alert">{error}</p>}
        {done && <p className="drawer-done" role="status">{done}</p>}
        {working && <p className="drawer-working" role="status">{working}</p>}

        <section>
          <h3>Files &amp; links <small>{sources.length} of {MAX_CONTEXT_SOURCES}</small></h3>
          {!loaded && !error ? (
            <p className="muted">Loading attached files…</p>
          ) : sources.length ? (
            <ul className="source-rows">
              {sources.map((source) => (
                <li key={source.id}>
                  <Icon name={source.kind === "url" ? "link" : "document"} size={18} />
                  <span>
                    <b>{source.title}</b>
                    <small>{source.kind === "url" ? source.url : source.filename}</small>
                  </span>
                  <button type="button" className="soft" disabled={busy} onClick={() => remove(source)} aria-label={`Remove ${source.title}`}>
                    <Icon name="x" size={14} />
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">No files or links yet. Slides use your topic and notes.</p>
          )}
        </section>

        <section>
          <h3>Add a file</h3>
          <label className="file-drop">
            <Icon name="upload" size={18} />
            <span>Choose a PDF or .txt file (up to 8 MB)</span>
            <input
              ref={fileInput}
              type="file"
              accept=".pdf,.txt,application/pdf,text/plain"
              disabled={busy || sources.length >= MAX_CONTEXT_SOURCES}
              onChange={(e) => addFile(e.target.files?.[0])}
            />
          </label>
        </section>

        <section>
          <h3>Add a link</h3>
          <div className="link-row">
            <input
              type="url"
              inputMode="url"
              placeholder="https://"
              aria-label="Curriculum or reference link"
              value={link}
              onChange={(e) => setLink(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addLink();
                }
              }}
            />
            <button type="button" className="soft" disabled={busy || !link.trim() || sources.length >= MAX_CONTEXT_SOURCES} onClick={addLink}>
              <Icon name="plus" size={14} />
              Add
            </button>
          </div>
        </section>

        <section>
          <h3>
            <label htmlFor="context-notes">Extra context notes</label>
            <small>{notes.length} / {MAX_CONTEXT_NOTES}</small>
          </h3>
          <textarea
            id="context-notes"
            rows={5}
            maxLength={MAX_CONTEXT_NOTES}
            placeholder="Anything the slides should cover, avoid, or emphasize"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          <button
            type="button"
            className="soft"
            disabled={busy || cleanNotes(notes) === savedNotes}
            onClick={() => void run("Saving notes…", async () => {
              await persistNotes();
              setDone("Notes saved. Regenerate to apply them.");
            })}
          >
            <Icon name="check" size={14} />
            Save notes
          </button>
        </section>

        {summary && (
          <details className="lesson-summary">
            <summary>Lesson summary</summary>
            <p>{summary}</p>
          </details>
        )}
      </aside>
    </div>
  );
}
