"use client";
import { useEffect, useRef, useState } from "react";
import { PrintButton } from "./print/print-button";
import { Icon } from "@/components/icon";
import { PptxButton } from "@/components/editor/pptx-button";
import { FormatBar, type FormatMenuId } from "@/components/editor/format-bar";
import { Slide } from "@/components/editor/slide";
import { Presenter } from "@/components/editor/presenter";
import { history, push, redo, undo, type History } from "@/lib/editor/history";
import { applyProposal, chatSelection, type Proposal } from "@/lib/editor/chat";
import { deckSources } from "@/lib/editor/citations";
import { recapProposal } from "@/lib/editor/sample-deck";
import { imageAction, withImage } from "@/lib/editor/images";
import { animationTargets, resolveTargets } from "@/lib/editor/targets";
import { textElements, type DocumentImage, type EditorDeck, type EditorSlide, type Selection } from "@/lib/editor/types";
import { parseAnimationRequest, type AnimationStep } from "@/lib/editor/animations";
import { httpsHref } from "@/lib/notes";
import { LocalStore, SupabaseStore, type EditorStore } from "./store";
import { loadDocumentImages, type Route } from "./editor-actions";
import { Panel, type Mode } from "./panel";
import { ContextDrawer, routeContextApi, type ContextApi } from "./context-drawer";
import { mergeRegenerated, regenerationPlan, type RegeneratedSlide } from "@/lib/editor/context-files";
import { useAutosave } from "@/hooks/use-autosave";
import { RevisionDrawer } from "@/components/editor/revision-drawer";
import { LocalRevisionRepository } from "@/lib/adapters/local";
import { err, ok } from "@/lib/domain/result";
import type { DeckRevision } from "@/lib/ports/revision-repository";
import "./editor.css";

const none = { kind: "none" } as const;
type Props = {
  initial: EditorDeck;
  route?: Route & { dayCount: number };
  demo?: {
    day: number;
    dayCount: number;
    navigate: (day: number) => void;
    onHome?: () => void;
    onNewDeck?: () => void;
    store: EditorStore;
  };
  left: number;
  start?: number;
  seeded?: boolean;
  state?: string;
  initialPresent?: boolean;
  initialPrint?: boolean;
  context: string;
  documentImages?: DocumentImage[];
  /** Context & files backend; defaults to the signed-in plan when route is set. */
  contextApi?: ContextApi;
};

export function DeckEditor({ initial, route, demo, left, start = 0, seeded = false, state, initialPresent = false, initialPrint = false, context, documentImages: initialDocImages, contextApi }: Props) {
  const [filesApi] = useState<ContextApi | undefined>(() => contextApi ?? (route ? routeContextApi(route) : undefined));
  const [drawerMounted, setDrawerMounted] = useState(false);
  const [regenBusy, setRegenBusy] = useState(false);
  const [drawerFocus, setDrawerFocus] = useState(0);
  const [store] = useState<EditorStore>(() =>
    route ? new SupabaseStore(initial) : (demo?.store ?? new LocalStore(initial, seeded)),
  );
  const [h, setHistory] = useState(() => history(initial));
  const [pending, setPending] = useState<Extract<Proposal, { kind: "add_slide" }> | undefined>(
    state === "chat-inserted" ? recapProposal : undefined,
  );
  const [draft, setDraft] = useState<Proposal | undefined>(state === "chat" ? recapProposal : undefined);
  const deck = pending ? applyProposal(h, pending).present : h.present;
  const [current, go] = useState(start);
  const index = pending ? pending.afterPosition + 1 : current;
  const slide = deck.slides[index] || deck.slides[0];
  const [selection, select] = useState<Selection>(() =>
    state === "select-text" || state === "regen-text"
      ? {
          kind: "text",
          slideId: slide.id,
          elementId: "b0",
          start: 0,
          end: slide.elements[1].text.split(" ")[0].length,
        }
      : state === "regen-boxes"
        ? { kind: "elements", slideId: slide.id, elementIds: ["b0", "b1"] }
        : none,
  );
  const [mode, setMode] = useState<Mode | undefined>(
    state === "regen-text" || state === "regen-boxes"
      ? "regen"
      : state === "animate-unsupported"
        ? "animate"
        : state === "chat-inserted"
          ? "chat"
          : ["regen", "animate", "add-image", "chat"].includes(state || "")
            ? (state as Mode)
            : undefined,
  );
  const [menu, setMenu] = useState<"add" | "files" | { x: number; y: number }>();
  const [formatMenu, setFormatMenu] = useState<FormatMenuId>(null);
  const [remaining, setRemaining] = useState(left);
  const [chatPrompt, setChatPrompt] = useState("");
  const [printing, setPrinting] = useState(initialPrint);
  const [present, setPresent] = useState(initialPresent || state === "present" || state === "present-marked");
  const [hint, setHint] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const [preview, setPreview] = useState<{ steps: AnimationStep[]; runId: number }>();
  const [inserted, setInserted] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const localRevRepo = useRef<LocalRevisionRepository | null>(null);
  if (!localRevRepo.current) localRevRepo.current = new LocalRevisionRepository();

  const autosave = useAutosave({
    deckId: initial.id,
    initialVersion: 1,
    transport: async (input) => {
      if (store.saveV2) return store.saveV2(input);
      const saved = await store.save(input.deck);
      return saved
        ? ok({ version: input.expectedVersion + 1, updatedAt: new Date().toISOString(), idempotent: false })
        : err("INTERNAL_ERROR", "Could not save deck changes.");
    },
    onRecovered: (snapshot) => {
      setHistory((prev) => push(prev, snapshot.deck));
    },
  });

  const statusLabel =
    autosave.state.status === "saving"
      ? "Saving…"
      : autosave.state.status === "dirty"
        ? "Unsaved changes"
        : autosave.state.status === "offline"
          ? "Offline — saved locally"
          : autosave.state.status === "conflict"
            ? "Conflict detected"
            : autosave.state.status === "error"
              ? "Save failed"
              : "Saved";
  const [docImages, setDocImages] = useState<DocumentImage[]>(initialDocImages ?? []);
  const [docImagesLoaded, setDocImagesLoaded] = useState(!route);
  const [docImagesLoading, setDocImagesLoading] = useState(false);

  async function ensureDocumentImages() {
    if (docImagesLoaded || docImagesLoading || !route) return;
    setDocImagesLoading(true);
    try {
      const res = await loadDocumentImages(route.planId);
      if (res.images.length) {
        setDocImages((prev) => {
          const seen = new Set(prev.map((img) => img.id));
          return [...prev, ...res.images.filter((img) => !seen.has(img.id))];
        });
      }
    } finally {
      setDocImagesLoaded(true);
      setDocImagesLoading(false);
    }
  }

  function addDocumentImages(incoming: DocumentImage[]) {
    setDocImages((prev) => {
      const seen = new Set(prev.map((img) => img.id));
      return [...prev, ...incoming.filter((img) => !seen.has(img.id))];
    });
  }
  const queue = useRef(Promise.resolve(true));
  const latest = useRef(h);
  latest.current = h;
  const active = useRef<HTMLButtonElement>(null);
  const lastSelectedRef = useRef<number | null>(null);
  const selected = selection.kind === "slides" ? selection.slideIds : [];
  const imageSelected =
    selection.kind === "elements" &&
    slide.elements.some((e) => e.kind === "image" && selection.elementIds.includes(e.id));
  const actionSelection = mode === "chat" ? chatSelection(deck, selection, slide, chatPrompt) : selection;
  const scope = resolveTargets(deck, actionSelection, slide.id);
  const shown =
    mode === "chat" && draft?.kind === "edit" && actionSelection !== selection
      ? (deck.slides.find((s) => s.id === (scope.targets[0]?.slideId ?? scope.skippedLocked[0])) ?? slide)
      : slide;
  const [animationDraft, setAnimations] = useState<{ slideId: string; steps: AnimationStep[] }[]>();
  const bounce = state === "animate-unsupported" ? "make the bullets bounce in" : "";
  const animations =
    animationDraft ??
    (mode === "animate"
      ? scope.targets.map((t) => {
          const steps = deck.slides[t.position].animations.filter((s) => t.elements.some((e) => e.id === s.elementId));
          const defaults = t.elements.filter((e) => e.kind !== "image" || selection.kind === "elements");
          return {
            slideId: t.slideId,
            steps: steps.length ? steps : parseAnimationRequest(bounce || "fade", defaults),
          };
        })
      : []);
  const targets =
    mode === "animate"
      ? animationTargets(scope.targets, animations)
      : draft?.kind === "edit"
        ? draft.targets
        : scope.targets;
  const target = targets.find((t) => t.slideId === shown.id);
  const canvasTarget =
    mode === "generate" || (mode === "chat" && draft?.kind !== "edit") || !mode
      ? undefined
      : mode === "add-image"
        ? target && shown.elements.filter((e) => e.kind === "image")
        : target?.elements;
  const sources = deckSources(deck);
  const allowanceKey = "homeroom:images:" + new Date().toISOString().slice(0, 7);
  useEffect(() => {
    const loaded = store.load();
    setHistory(history(loaded));
    go(Math.min(start, loaded.slides.length - 1));
    try {
      setHint(!seeded && !localStorage.getItem("homeroom:hint"));
      if (!route && !seeded) setRemaining(Number(localStorage.getItem(allowanceKey) ?? left));
    } catch {}
  }, [store, seeded, start]);
  useEffect(() => {
    active.current?.scrollIntoView({ block: "nearest" });
  }, [index, deck.slides.length]);
  function close() {
    setDraft(undefined);
    setPending(undefined);
    setChatPrompt("");
    setAnimations(undefined);
    setMode(undefined);
    setMenu(undefined);
    setFormatMenu(null);
    setPreview(undefined);
  }
  function commit(next: History<EditorDeck>, position = index) {
    if (next === h) return;
    setHistory(next);
    go(Math.min(next.present.slides.length - 1, position));
    setInserted(false);
    save(next.present);
  }
  function save(snapshot: EditorDeck) {
    autosave.schedule(snapshot);
    const saving = queue.current.then(async () => {
      await autosave.flush();
      return autosave.state.status !== "error" && autosave.state.status !== "conflict";
    });
    queue.current = saving;
  }

  async function reloadLatestDeck() {
    if (!route) return;
    const res = await fetch(`/api/decks/${encodeURIComponent(deck.id)}/autosave`, { cache: "no-store" });
    if (!res.ok) return;
    const data = (await res.json()) as { deck: EditorDeck; version: number; updatedAt: string };
    if (data?.deck?.slides?.length) {
      setHistory(history(data.deck));
      autosave.resolveWithLatest(data.version, data.updatedAt);
    }
  }

  function saveConflictAsCopy() {
    try {
      const copyKey = `homeroom:conflict-copy:${deck.id}:${Date.now()}`;
      localStorage.setItem(copyKey, JSON.stringify({ ...deck, title: `${deck.title} (Copy)` }));
      const blob = new Blob([JSON.stringify({ ...deck, title: `${deck.title} (Copy)` }, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(deck.title || "deck").replace(/[^a-z0-9_-]+/gi, "-")}-copy.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {}
  }

  async function handleRestoreRevision(rev: DeckRevision) {
    if (!route) {
      const restored: EditorDeck = { ...deck, title: rev.title, slides: rev.slides };
      commit(push(h, restored));
      return;
    }
    const res = await fetch(`/api/decks/${encodeURIComponent(deck.id)}/revisions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "restore",
        revisionId: rev.id,
        expectedVersion: autosave.state.version,
        currentTheme: deck.theme,
      }),
    });
    if (!res.ok) return;
    const data = (await res.json()) as { deck: EditorDeck; version: number; updatedAt: string };
    setHistory(push(h, data.deck));
    autosave.resolveWithLatest(data.version, data.updatedAt);
  }
  function change(patch: Partial<EditorSlide>) {
    commit(push(h, { ...deck, slides: deck.slides.map((s) => (s.id === slide.id ? { ...s, ...patch } : s)) }));
  }
  function jump(i: number) {
    go(i);
    select(none);
    close();
    setInserted(false);
  }
  function travel(back = true) {
    close();
    select(none);
    commit(back ? undo(h) : redo(h));
  }
  function insert(proposal: Proposal) {
    const p =
      proposal.kind === "add_slide" ? { ...proposal, slide: { ...proposal.slide, id: crypto.randomUUID() } } : proposal;
    if (mode === "chat" && p.kind === "add_slide") {
      setPending(p);
      setDraft(undefined);
      select(none);
      return;
    }
    const position = p.kind === "add_slide" ? p.afterPosition + 1 : (p.targets[0]?.position ?? index);
    commit(applyProposal(h, p), position);
    select(none);
    close();
    setInserted(mode === "chat" || mode === "generate");
  }
  function addElement(kind: "bullet" | "body", callout = false) {
    const id = "el-" + crypto.randomUUID().slice(0, 8);
    const maxPos = slide.elements.reduce((m, e) => Math.max(m, e.position), 0);
    const next = {
      id,
      kind,
      text: callout ? "Key takeaway: " : kind === "bullet" ? "New bullet point" : "Additional note",
      position: maxPos + 1,
      ...(callout ? { style: { callout: true } } : {}),
    };
    change({ elements: [...slide.elements, next] });
    select({ kind: "elements", slideId: slide.id, elementIds: [id] });
    setMenu(undefined);
  }
  function add(duplicate = false) {
    insert({
      kind: "add_slide",
      afterPosition: index,
      slide: duplicate
        ? slide
        : {
            id: "",
            position: index + 1,
            locked: false,
            notes: "",
            elements: textElements("", []),
            animations: [],
            citations: [],
          },
    });
  }
  function check(ids: string[]) {
    select(ids.length ? { kind: "slides", slideIds: ids } : none);
    if (ids.length && !ids.includes(slide.id)) go(deck.slides.findIndex((s) => s.id === ids[0]));
  }
  function toggleSelectSlide(i: number, slideId: string, shiftKey: boolean) {
    if (shiftKey && lastSelectedRef.current !== null) {
      const startIdx = Math.min(lastSelectedRef.current, i);
      const endIdx = Math.max(lastSelectedRef.current, i);
      const rangeIds = deck.slides.slice(startIdx, endIdx + 1).map((s) => s.id);
      const merged = Array.from(new Set([...selected, ...rangeIds]));
      check(merged);
    } else {
      const next = selected.includes(slideId)
        ? selected.filter((id) => id !== slideId)
        : [...selected, slideId];
      check(next);
    }
    lastSelectedRef.current = i;
  }
  function toggleSlideLock(slideId: string) {
    commit(
      push(h, {
        ...deck,
        slides: deck.slides.map((s) => (s.id === slideId ? { ...s, locked: !s.locked } : s)),
      }),
    );
    close();
  }
  function setSelectedSlidesLocked(locked: boolean) {
    if (!selected.length) return;
    const ids = new Set(selected);
    if (!deck.slides.some((s) => ids.has(s.id) && s.locked !== locked)) return;
    commit(
      push(h, {
        ...deck,
        slides: deck.slides.map((s) => (ids.has(s.id) ? { ...s, locked } : s)),
      }),
    );
    close();
  }
  function lock() {
    toggleSlideLock(slide.id);
  }
  function open(next: Mode) {
    setMenu(undefined);
    setFormatMenu(null);
    if (selection.kind === "slides" && slide.locked && scope.targets.length && next !== "generate")
      go(scope.targets[0].position);
    if (next === "add-image" && selection.kind !== "slides" && !imageSelected) select(none);
    if (next === "generate" || (imageSelected && next !== "animate" && next !== "add-image")) select(none);
    setAnimations(undefined);
    setMode(next);
  }
  function exit() {
    setPresent(false);
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  }
  useEffect(() => {
    function key(ev: KeyboardEvent) {
      if (printing || present) return;
      if (ev.key === "Escape") {
        if (mode && document.querySelector(".dialog [aria-busy=true]")) return;
        close();
        select(none);
        return;
      }
      if (
        mode ||
        menu === "files" ||
        ev.target instanceof HTMLInputElement ||
        ev.target instanceof HTMLTextAreaElement ||
        (ev.target as HTMLElement)?.isContentEditable
      )
        return;
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "z") {
        ev.preventDefault();
        travel(!ev.shiftKey);
      }
      if (ev.key === "Delete" && imageSelected) {
        change(withImage(slide));
        select(none);
      } else if (ev.key === "Delete" && selection.kind === "elements" && selection.slideId === slide.id) {
        const removable = selection.elementIds.filter((id) => {
          const el = slide.elements.find((e) => e.id === id);
          return el && el.kind !== "title";
        });
        if (removable.length) {
          const remaining = slide.elements.filter((e) => !removable.includes(e.id));
          if (remaining.length) {
            change({ elements: remaining });
            select(none);
          }
        }
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  const lockButton = (
    <button onClick={lock} aria-label={slide.locked ? "Unlock slide" : "Lock slide"}>
      <Icon name={slide.locked ? "lock" : "unlock"} size={17} />
      {slide.locked ? "Unlock" : "Lock"}
    </button>
  );
  if (printing)
    return (
      <div className="editor content">
        <div className="print-bar actions no-print">
          <button className="soft" onClick={() => setPrinting(false)}>
            Back to the deck
          </button>
          <PrintButton />
        </div>
        {deck.slides.map((slide) => (
          <div className="print-slide" key={slide.id}>
            <Slide theme={deck.theme} slide={slide} />
          </div>
        ))}
      </div>
    );

  const plan = route ?? demo;
  const regenPlan = regenerationPlan(deck);
  function openFiles() {
    setFormatMenu(null);
    setMode(undefined);
    setDrawerMounted(true);
    setMenu("files");
  }
  function applyRegenerated(slides: RegeneratedSlide[]) {
    const base = latest.current;
    commit(push(base, mergeRegenerated(base.present, slides)));
  }
  function dayLink(day: number, label: string) {
    const href = route
      ? `/plans/${route.planId}` + (day ? `/days/${day}` : "")
      : day
        ? `?step=editor&day=${day}`
        : "?step=outline";
    return (
      <a
        className="control"
        href={href}
        aria-label={label}
        title={label}
        onClick={async (event) => {
          event.preventDefault();
          if (!(await queue.current)) return;
          if (demo) demo.navigate(day);
          else location.assign(href);
        }}
      >
        {day ? label : <Icon name="back" />}
      </a>
    );
  }
  const exportLabel = (
    <>
      <Icon name="download" size={17} />
      Export PDF
    </>
  );
  return (
    <div
      className="editor"
      onClick={() => {
        setMenu(undefined);
        setFormatMenu(null);
      }}
    >
      <div className="workspace" inert={present}>
        <header>
          <a
            className="control home-nav"
            href={demo ? "/demo/mvp" : "/"}
            aria-label="All decks"
            title="Save and return to all decks"
            onClick={async (event) => {
              event.preventDefault();
              await autosave.flush({ keepalive: true });
              
              if (demo?.onHome) demo.onHome();
              else location.assign(demo ? "/demo/mvp" : "/");
            }}
          >
            <Icon name="home" size={16} />
            <span>All decks</span>
          </a>
          {plan ? dayLink(0, route ? "Plan overview" : "Back to outline") : null}
          <div className="heading">
            {plan && plan.dayCount > 1 ? (
              <nav className="day-nav">
                {plan.day > 1 && dayLink(plan.day - 1, "Previous day")}
                Day {plan.day} of {plan.dayCount}
                {plan.day < plan.dayCount && dayLink(plan.day + 1, "Next day")}
              </nav>
            ) : (
              <a
                className="brand-home"
                href={demo ? "/demo/mvp" : "/"}
                onClick={async (event) => {
                  event.preventDefault();
                  await queue.current.then(() => store.save(latest.current.present)).catch(() => false);
                  if (demo?.onHome) demo.onHome();
                  else location.assign(demo ? "/demo/mvp" : "/");
                }}
              >
                Homeroom
              </a>
            )}
            <div className="row">
              <input
                aria-label="Deck title"
                key={deck.title}
                defaultValue={deck.title}
                style={{ width: Math.max(9, deck.title.length * 0.93) + "ch" }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.currentTarget.blur();
                }}
                onBlur={(ev) => {
                  const title = ev.target.value.trim() || "Untitled deck";
                  ev.target.value = title;
                  if (title !== deck.title) commit(push(h, { ...deck, title }));
                }}
              />
              <a
                className="control chip"
                href={demo ? "/demo/mvp?new=1" : "/?new=1"}
                onClick={async (event) => {
                  event.preventDefault();
                  await queue.current.then(() => store.save(latest.current.present)).catch(() => false);
                  if (demo?.onNewDeck) demo.onNewDeck();
                  else location.assign(demo ? "/demo/mvp?new=1" : "/?new=1");
                }}
              >
                <Icon name="plus" size={14} />
                New deck
              </a>
            </div>
          </div>
          {filesApi ? (
            <>
              <button
                type="button"
                className="soft context"
                aria-expanded={menu === "files"}
                aria-haspopup="dialog"
                onClick={(e) => {
                  e.stopPropagation();
                  openFiles();
                }}
              >
                <Icon name="folder" size={16} />
                Context &amp; files
              </button>
              <button
                type="button"
                className="soft regen-head"
                title={regenPlan.summary}
                aria-label={`Regenerate. ${regenPlan.summary}`}
                disabled={regenBusy}
                onClick={(e) => {
                  e.stopPropagation();
                  openFiles();
                  setDrawerFocus((n) => n + 1);
                }}
              >
                <Icon name="refresh" size={16} />
                {regenBusy ? "Regenerating…" : "Regenerate"}
                {!regenBusy && <small className="regen-count">{regenPlan.blocked ? "all locked" : `${regenPlan.unlocked} unlocked`}</small>}
              </button>
            </>
          ) : (
            <span className="context-info muted" title={context}>Sample deck</span>
          )}
          <button
            type="button"
            className="soft"
            title="Version history"
            onClick={() => setHistoryOpen(true)}
          >
            History
          </button>
          <span className="status" role="status">
            {!pending && autosave.state.status === "saved" && <Icon name="check" size={16} />}
            {pending ? "Unsaved preview" : statusLabel}
            {autosave.state.status === "error" && (
              <button type="button" onClick={() => void autosave.flush()}>Retry</button>
            )}
            {autosave.state.status === "conflict" && (
              <>
                <button type="button" onClick={() => void reloadLatestDeck()}>Reload Latest</button>
                <button type="button" onClick={saveConflictAsCopy}>Save as Copy</button>
              </>
            )}
          </span>
          <button
            className="primary"
            onClick={() => {
              select(none);
              setPresent(true);
              document.documentElement.requestFullscreen?.().catch(() => {});
            }}
          >
            <Icon name="play" size={16} />
            Present
          </button>
          <PptxButton
            className="soft"
            href={route ? `/api/plans/${route.planId}/days/${route.day}/pptx` : undefined}
            deck={() => h.present}
          />
          {route ? (
            <a
              className="primary control"
              href={`/plans/${route.planId}/days/${route.day}/print`}
              onClick={async (ev) => {
                ev.preventDefault();
                const url = ev.currentTarget.href;
                if (await queue.current) location.assign(url);
              }}
            >
              {exportLabel}
            </a>
          ) : (
            <button className="primary" onClick={() => (demo ? setPrinting(true) : window.print())}>
              {exportLabel}
            </button>
          )}
        </header>
        <div role="toolbar" aria-label="Editing toolbar" className="tools">
          <button aria-label="Undo" disabled={!h.past.length} onClick={() => travel()}>
            <Icon name="undo" />
          </button>
          <button aria-label="Redo" disabled={!h.future.length} onClick={() => travel(false)}>
            <Icon name="redo" />
          </button>
          <i />
          <div className="picker-anchor">
            <button
              type="button"
              aria-expanded={menu === "add"}
              onClick={(e) => {
                e.stopPropagation();
                setFormatMenu(null);
                setMenu(menu === "add" ? undefined : "add");
              }}
            >
              <Icon name="plus" />
              Add slide
              <Icon name="chevron" size={15} />
            </button>
            {menu === "add" && (
              <div className="picker-popover element-menu" role="menu" onClick={(e) => e.stopPropagation()}>
                <button type="button" role="menuitem" className="font-option" onClick={() => add()}>
                  Blank slide
                </button>
                <button type="button" role="menuitem" className="font-option" onClick={() => open("generate")}>
                  <Icon name="stars" size={15} />
                  Generate with AI
                </button>
              </div>
            )}
          </div>
          <i />
          <button className="soft" onClick={() => open("add-image")}>
            <Icon name="image" size={17} />
            {imageAction(slide).title}
          </button>
          <button className="soft" onClick={() => open("animate")}>
            <Icon name="motion" size={17} />
            Animate
          </button>
          <button
            disabled={scope.disabled}
            className="primary"
            onClick={() => open(imageSelected ? "add-image" : "regen")}
          >
            <Icon name="stars" size={17} />
            {imageSelected ? "Regenerate image" : scope.label}
          </button>
          <i />
          {lockButton}
          {scope.note && <span>{scope.note}</span>}
        </div>

        {typeof menu === "object" && (
          <div className="menu" style={{ left: menu.x, top: menu.y }}>
            <button onClick={lock}>{slide.locked ? "Unlock" : "Lock"} slide</button>
            <button onClick={() => add(true)}>Duplicate</button>
            <button
              disabled={deck.slides.length === 1}
              onClick={() => {
                const slides = deck.slides.filter((s) => s.id !== slide.id).map((s, position) => ({ ...s, position }));
                commit(push(h, { ...deck, slides }));
                select(none);
              }}
            >
              Delete
            </button>
          </div>
        )}
        <FormatBar
          deck={deck}
          slide={slide}
          selection={selection}
          disabled={!!pending}
          change={change}
          setTheme={(theme) => commit(push(h, { ...deck, theme }))}
          openMenu={formatMenu}
          setOpenMenu={(next) => {
            if (next) {
              setMenu(undefined);
              if (mode) close();
            }
            setFormatMenu(next);
          }}
          onAddElement={addElement}
        />
        <div className="layout">
          <aside className="rail" aria-label="Slides">
            <div className="row">
              <strong>{selected.length ? selected.length + " selected" : deck.slides.length + " slides"}</strong>
              <button
                className="chip"
                onClick={() => check(selected.length === deck.slides.length ? [] : deck.slides.map((s) => s.id))}
              >
                {selected.length === deck.slides.length ? "Clear all" : "Select all"}
              </button>
            </div>
            {selected.length > 0 && (
              <div className="rail-bulk" role="toolbar" aria-label="Selected slides actions">
                <button
                  type="button"
                  className="chip"
                  disabled={deck.slides.filter((s) => selected.includes(s.id)).every((s) => s.locked)}
                  onClick={() => setSelectedSlidesLocked(true)}
                >
                  <Icon name="lock" size={14} />
                  Lock selected
                </button>
                <button
                  type="button"
                  className="chip"
                  disabled={deck.slides.filter((s) => selected.includes(s.id)).every((s) => !s.locked)}
                  onClick={() => setSelectedSlidesLocked(false)}
                >
                  <Icon name="unlock" size={14} />
                  Unlock selected
                </button>
                <button type="button" className="chip" onClick={() => check([])}>
                  Clear
                </button>
              </div>
            )}
            {deck.slides.map((s, i) => (
              <div
                className={"thumb" + (selected.includes(s.id) ? " is-selected" : "")}
                key={s.id}
                onContextMenu={(e) => {
                  e.preventDefault();
                  jump(i);
                  setMenu({
                    x: Math.min(innerWidth - 180, e.clientX),
                    y: Math.min(innerHeight - 165, e.clientY),
                  });
                }}
              >
                <input
                  aria-label={"Select slide " + (i + 1)}
                  type="checkbox"
                  checked={selected.includes(s.id)}
                  onClick={(ev) => {
                    ev.stopPropagation();
                    toggleSelectSlide(i, s.id, ev.shiftKey);
                  }}
                  onChange={() => {}}
                />
                <span className="thumb-num">{i + 1}</span>
                <div className="thumb-card">
                  <button
                    type="button"
                    className="thumb-slide"
                    ref={index === i ? active : null}
                    aria-current={index === i}
                    aria-label={"Slide " + (i + 1) + (s.locked ? ", locked" : "")}
                    onClick={(ev) => {
                      if (ev.metaKey || ev.ctrlKey || ev.shiftKey) {
                        ev.preventDefault();
                        toggleSelectSlide(i, s.id, ev.shiftKey);
                      } else {
                        jump(i);
                        lastSelectedRef.current = i;
                      }
                    }}
                  >
                    <Slide theme={deck.theme} slide={s} />
                    {s.marked && (
                      <span className="pin marked">
                        <Icon name="flag" size={15} />
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    className={"thumb-lock" + (s.locked ? " locked" : "")}
                    aria-label={(s.locked ? "Unlock slide " : "Lock slide ") + (i + 1)}
                    aria-pressed={s.locked}
                    title={s.locked ? "Unlock slide (allow AI edits)" : "Lock slide (protect from AI edits)"}
                    onClick={(ev) => {
                      ev.stopPropagation();
                      toggleSlideLock(s.id);
                    }}
                  >
                    <Icon name={s.locked ? "lock" : "unlock"} size={14} />
                  </button>
                </div>
              </div>
            ))}
          </aside>
          <main>
            {!present && slide.marked && (
              <div className="flag-banner" role="status">
                <Icon name="flag" size={17} />
                Flagged during presentation
                <button type="button" className="soft" onClick={() => change({ marked: false })}>
                  Clear flag
                </button>
              </div>
            )}
            {hint && (
              <div className="hint">
                <Icon name="stars" size={17} />
                Tip: click a text box to select it, or drag across words to regenerate just those.
                <button
                  aria-label="Dismiss hint"
                  onClick={() => {
                    setHint(false);
                    try {
                      localStorage.setItem("homeroom:hint", "1");
                    } catch {}
                  }}
                >
                  <Icon name="x" size={16} />
                </button>
              </div>
            )}
            <div className="mini row">
              <strong>
                Slide {shown.position + 1} of {deck.slides.length}
              </strong>
              {shown.locked && "Skipped (locked) · Manual edits allowed"}
              {selection.kind === "elements" &&
                selection.slideId === slide.id &&
                (() => {
                  const count = selection.elementIds.filter((id) =>
                    slide.elements.some((e) => e.id === id && e.kind !== "image"),
                  ).length;
                  return count >= 1 ? (
                    <span className="selection-chip" role="status">
                      {count} {count === 1 ? "box" : "boxes"} selected
                      <span aria-hidden="true">&middot;</span>
                      <button type="button" className="selection-chip-clear" onClick={() => select(none)}>
                        Clear
                      </button>
                    </span>
                  ) : null;
                })()}
              {lockButton}
            </div>
            {pending && <strong className="preview-label">Preview - not saved yet</strong>}
            <div className={"canvas" + (pending || inserted ? " inserted" : "")}>
              <Slide
                theme={deck.theme}
                key={shown.id}
                slide={shown}
                play={preview && { steps: preview.steps, group: 0, auto: true, runId: preview.runId }}
                controls={
                  preview
                    ? undefined
                    : {
                        panelOpen: !!mode,
                        selection,
                        select,
                        edit: (id, text) => {
                          if (text !== slide.elements.find((e) => e.id === id)?.text)
                            change({
                              elements: slide.elements.map((e) => (e.id === id ? { ...e, text } : e)),
                            });
                        },
                        cite: (n) => {
                          setHighlight(n);
                          document.getElementById("source-" + n)?.scrollIntoView({ block: "nearest" });
                        },
                        sources: sources.map((c) => c.chunkId),
                        target: canvasTarget?.map((e) => e.id),
                        floating: !mode && !imageSelected && !scope.disabled ? scope.label : undefined,
                        regenerate: () => open("regen"),
                      }
                }
              />
            </div>
            {inserted && (
              <div className="row">
                Inserted preview<button onClick={() => travel()}>Undo</button>
                <button onClick={() => setInserted(false)}>Keep</button>
              </div>
            )}
            <label className="notes">
              <strong>
                <Icon name="pencil" size={16} />
                Speaker notes
              </strong>
              <textarea
                key={shown.id + shown.notes}
                defaultValue={shown.notes}
                placeholder="Click to add speaker notes"
                onBlur={(ev) => {
                  if (ev.target.value !== shown.notes) change({ notes: ev.target.value });
                }}
              />
            </label>
          </main>
          <aside className="sources" aria-label="Sources">
            <div className="row">
              <h2>
                <Icon name="list" />
                Sources
              </h2>
              <small>{sources.length} used</small>
            </div>
            <p>Click a [number] on a slide, or click a source here.</p>
            {sources.map((c, i) => {
              const href = httpsHref(c.url);
              const used = deck.slides
                .filter((s) => s.citations.some((x) => x.chunkId === c.chunkId))
                .map((s) => s.position + 1);
              return (
                <div
                  id={"source-" + (i + 1)}
                  className={"source" + (highlight === i + 1 ? " active" : "")}
                  key={c.chunkId}
                >
                  <button onClick={() => setHighlight(highlight === i + 1 ? 0 : i + 1)}>
                    <b>[{i + 1}]</b>
                    {c.labelTitle}
                  </button>
                  <small>
                    {href ? (
                      <a href={href} target="_blank" rel="noreferrer">
                        {new URL(href).hostname}
                      </a>
                    ) : (
                      c.filename || c.kind
                    )}
                  </small>
                  <small>
                    Slide{used.length === 1 ? "" : "s"} {used.join(", ")}
                  </small>
                </div>
              );
            })}
          </aside>
        </div>
        {!mode && (
          <button className="primary ask" onClick={() => open("chat")}>
            <Icon name="chat" />
            Ask Homeroom
          </button>
        )}
      </div>
      {mode && (
        <Panel
          key={mode}
          animations={animations}
          setAnimations={setAnimations}
          mode={mode}
          deck={deck}
          slide={slide}
          selection={actionSelection}
          onPrompt={setChatPrompt}
          route={route}
          left={remaining}
          setLeft={(n) => {
            setRemaining(n);
            if (!route && !demo)
              try {
                localStorage.setItem(allowanceKey, String(n));
              } catch {}
          }}
          close={close}
          apply={insert}
          update={(slides) => {
            commit(push(h, { ...deck, slides }));
            close();
            select(none);
          }}
          preview={(id, steps) => {
            go(deck.slides.findIndex((s) => s.id === id));
            setPreview((prev) => ({ steps: [...steps], runId: (prev?.runId ?? 0) + 1 }));
          }}
          flush={() => queue.current}
          demo={state}
          draft={draft}
          setDraft={setDraft}
          pending={pending}
          keep={() => {
            if (pending) commit(applyProposal(h, pending), index);
            close();
          }}
          documentImages={docImages}
          documentImagesLoading={docImagesLoading}
          onLoadDocumentImages={ensureDocumentImages}
          onAddDocumentImages={addDocumentImages}
          cancelPreview={() => {
            setDraft(pending);
            setPending(undefined);
          }}
        />
      )}
      <RevisionDrawer
        open={historyOpen}
        deckId={deck.id}
        isDemo={!route}
        onClose={() => setHistoryOpen(false)}
        onRestore={handleRestoreRevision}
        loadDemoRevisions={async () => {
          const res = await localRevRepo.current!.listRevisions("demo", deck.id);
          return res.ok ? res.value : [];
        }}
      />
      {present && (
        <Presenter
          theme={deck.theme}
          key={slide.id}
          slide={slide}
          total={deck.slides.length}
          go={go}
          mark={() => change({ marked: !slide.marked })}
          exit={exit}
        />
      )}
      {!route && !demo && (
        <div className="printing">
          {deck.slides.map((s) => (
            <Slide theme={deck.theme} key={s.id} slide={s} />
          ))}
        </div>
      )}
      {filesApi && drawerMounted && (
        <ContextDrawer
          open={menu === "files"}
          api={filesApi}
          deck={deck}
          summary={context}
          focusKey={drawerFocus}
          onClose={() => setMenu(undefined)}
          onBusy={setRegenBusy}
          onApply={applyRegenerated}
          onImagesAdded={(images) => {
            addDocumentImages(images);
          }}
          onSourceRemoved={(source) => {
            if (source.filename) setDocImages((prev) => prev.filter((img) => img.filename !== source.filename));
          }}
        />
      )}
    </div>
  );
}
