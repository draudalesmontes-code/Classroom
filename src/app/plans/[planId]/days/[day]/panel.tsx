import { useState } from "react";
import { Icon } from "@/components/icon";
import { Steps } from "@/components/editor/steps";
import { Picture } from "@/components/editor/slide";
import { effectNotice, parseAnimationRequest, type AnimationStep } from "@/lib/editor/animations";
import { proposalText, type Proposal } from "@/lib/editor/chat";
import { withImage, suggestImageDescription, imageAllowance, MONTHLY_IMAGES } from "@/lib/editor/images";
import { sampleImages } from "@/lib/editor/sample-deck";
import type { EditorDeck, EditorSlide, ImagePick, Selection } from "@/lib/editor/types";
import { resolveTargets } from "@/lib/editor/targets";
import { ask, type Operation, type Route } from "./editor-actions";

const titles = {
  regen: "Regenerate",
  animate: "Animate",
  chat: "Ask Homeroom",
  generate: "Generate with AI",
  "add-image": "Add image",
};
export type Mode = keyof typeof titles;

export function Panel({
  mode,
  deck,
  slide,
  selection,
  onPrompt,
  route,
  left,
  setLeft,
  close,
  apply,
  update,
  preview,
  flush,
  seeded,
}: {
  mode: Mode;
  deck: EditorDeck;
  slide: EditorSlide;
  selection: Selection;
  onPrompt: (prompt: string) => void;
  route?: Route;
  left: number;
  setLeft: (n: number) => void;
  close: () => void;
  apply: (p: Proposal) => void;
  update: (slides: EditorSlide[]) => void;
  preview: (id: string, steps: AnimationStep[]) => void;
  flush: () => Promise<boolean>;
  seeded: boolean;
}) {
  const scope = resolveTargets(deck, selection, slide.id);
  const image = mode === "add-image";
  const [prompt, setText] = useState(image ? suggestImageDescription(slide) : "");
  function setPrompt(value: string) {
    setText(value);
    if (mode === "chat") onPrompt(value);
  }
  const [picks, setPicks] = useState<ImagePick[]>(image && seeded ? sampleImages(prompt) : []);
  const [draft, setDraft] = useState<Proposal>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [animations, setAnimations] = useState(() =>
    scope.targets.map((t) => {
      const steps = deck.slides[t.position].animations.filter((s) => t.elements.some((e) => e.id === s.elementId));
      return { slideId: t.slideId, steps: steps.length ? steps : parseAnimationRequest("fade", t.elements) };
    }),
  );
  function change(fn: (s: EditorSlide) => EditorSlide) {
    update(deck.slides.map((s) => (scope.targets.some((t) => t.slideId === s.id) ? fn(s) : s)));
  }
  function insert(pic: ImagePick) {
    change((s) => withImage(s, pic));
  }
  async function run(op: Operation) {
    setBusy(true);
    setMessage("");
    try {
      if (!(await flush())) {
        setMessage("Save failed. Please save your changes before trying again.");
        return;
      }
      const result = await ask(op, route ?? { demo: deck, left }, slide.id, selection, prompt);
      if (result.error) setMessage(result.error);
      if (result.picks) {
        setPicks(result.picks);
        if (!result.picks.length)
          setMessage("No open-license matches. Try a shorter description or choose AI illustration.");
      }
      if (result.image) {
        setLeft(result.left);
        insert(result.image);
      }
      if (result.animations) {
        setAnimations(result.animations);
        setMessage(effectNotice(prompt));
      }
      if (result.proposal) {
        if (op === "regen") apply(result.proposal);
        else setDraft(result.proposal);
      }
    } catch {
      setMessage("Couldn’t complete that request. Please try again. Your slides are unchanged.");
    } finally {
      setBusy(false);
    }
  }
  const label = image
    ? "Describe the image"
    : mode === "animate"
      ? "Describe the animation"
      : mode === "chat"
        ? "Ask about this deck"
        : mode === "generate"
          ? "Describe the new slide"
          : "What would you like to change?";
  return (
    <aside className="dialog" role="dialog" aria-label={titles[mode]}>
      <div className="row">
        <h2>
          <Icon name="stars" />
          {titles[mode]}
        </h2>
        <button aria-label="Close" disabled={busy} onClick={close}>
          <Icon name="x" />
        </button>
      </div>
      <div className="scope">
        <strong>{scope.willEdit}</strong>
        {selection.kind === "none" && <small>Applies to the current slide.</small>}
        {!!scope.note && <p>Skipped (locked) · {scope.note}</p>}
        <button disabled={busy} onClick={close}>
          Change selection
        </button>
      </div>
      {mode === "chat" && (
        <>
          <small>Knows this deck and your lesson context</small>
          <p>Ask for a new slide or a rewrite. Review the suggestion before inserting it.</p>
        </>
      )}
      <fieldset aria-busy={busy} disabled={busy || (mode !== "chat" && scope.disabled)}>
        <label>
          {label}
          <textarea
            autoFocus
            value={prompt}
            onChange={(ev) => {
              setDraft(undefined);
              setPrompt(ev.target.value);
            }}
            placeholder={
              mode === "chat"
                ? "Add a slide recapping this…"
                : mode === "animate"
                  ? "Fade in the title, then fly in the bullets…"
                  : "Describe what you’d like…"
            }
          />
        </label>
        {(mode === "regen" || mode === "chat") && (
          <div>
            {(mode === "chat"
              ? ["Add a recap slide", "Add an example", "Shorten this text"]
              : ["Shorter", "Simpler words", "More examples", "More engaging", "Fix tone"]
            ).map((t) => (
              <button
                className="chip"
                key={t}
                onClick={() => {
                  setDraft(undefined);
                  setPrompt(t);
                }}
              >
                {t}
              </button>
            ))}
          </div>
        )}
        <button
          className="primary"
          disabled={scope.disabled || (!prompt.trim() && mode !== "regen")}
          onClick={() => run(image ? "search" : mode)}
        >
          {busy
            ? "Working…"
            : image
              ? "Search"
              : mode === "animate"
                ? "Generate steps"
                : mode === "chat"
                  ? "Send"
                  : mode === "regen"
                    ? scope.label
                    : "Generate"}
        </button>
        <div aria-live="polite">{message}</div>
        {image && (
          <>
            <strong>{imageAllowance(MONTHLY_IMAGES - left).label}</strong>
            <div className="picks">
              {picks.map((p) => (
                <button key={p.url} onClick={() => insert(p)}>
                  <Picture pick={p} />
                  {p.sourceLine}
                </button>
              ))}
              <button disabled={!left || !prompt.trim()} onClick={() => run("illustrate")}>
                <Icon name="stars" size={30} />
                AI illustration
              </button>
            </div>
            <small>Homeroom never uses your uploaded images to make new ones.</small>
          </>
        )}
        {mode === "animate" && (
          <>
            {animations.map(({ slideId, steps }) => (
              <Steps
                key={slideId}
                target={scope.targets.find((t) => t.slideId === slideId)!}
                steps={steps}
                update={(next) =>
                  setAnimations(animations.map((a) => (a.slideId === slideId ? { slideId, steps: next } : a)))
                }
                preview={() => preview(slideId, steps)}
              />
            ))}
            <button
              className="primary"
              onClick={() =>
                change((s) => {
                  const t = scope.targets.find((t) => t.slideId === s.id)!;
                  const keep = s.animations.filter((a) => !t.elements.some((e) => e.id === a.elementId));
                  return { ...s, animations: [...keep, ...animations.find((a) => a.slideId === s.id)!.steps] };
                })
              }
            >
              Apply animations
            </button>
          </>
        )}
        {draft && (
          <div className="scope">
            <strong>{proposalText(draft)}</strong>
            {(draft.kind === "add_slide" ? draft.slide.elements : draft.targets.flatMap((t) => t.elements)).map(
              (e, i) => (
                <p key={i}>{e.text}</p>
              ),
            )}
            <button className="primary" onClick={() => apply(draft)}>
              Insert
            </button>
            <button onClick={() => setDraft(undefined)}>Discard</button>
          </div>
        )}
      </fieldset>
    </aside>
  );
}
