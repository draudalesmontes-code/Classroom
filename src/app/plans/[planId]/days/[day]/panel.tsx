import { useState } from "react";
import { Icon } from "@/components/icon";
import { Steps } from "@/components/editor/steps";
import { Picture } from "@/components/editor/slide";
import { effectNotice, type AnimationStep } from "@/lib/editor/animations";
import { proposalText, type Proposal } from "@/lib/editor/chat";
import {
  imageAction,
  withImage,
  suggestImageDescription,
  imageAllowance,
  MONTHLY_IMAGES,
} from "@/lib/editor/images";
import { sampleImages } from "@/lib/editor/sample-deck";
import type { EditorDeck, EditorSlide, ImagePick, Selection } from "@/lib/editor/types";
import { animateButtonLabel, describeAnimations, resolveTargets } from "@/lib/editor/targets";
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
  animations,
  setAnimations,
  onPrompt,
  route,
  left,
  setLeft,
  close,
  apply,
  update,
  preview,
  flush,
  demo,
  draft,
  setDraft,
  pending,
  keep,
  cancelPreview,
}: {
  mode: Mode;
  deck: EditorDeck;
  slide: EditorSlide;
  selection: Selection;
  animations: { slideId: string; steps: AnimationStep[] }[];
  setAnimations: (next: typeof animations) => void;
  onPrompt: (prompt: string) => void;
  route?: Route;
  left: number;
  setLeft: (n: number) => void;
  close: () => void;
  apply: (p: Proposal) => void;
  update: (slides: EditorSlide[]) => void;
  preview: (id: string, steps: AnimationStep[]) => void;
  flush: () => Promise<boolean>;
  demo?: string;
  draft?: Proposal;
  setDraft: (draft?: Proposal) => void;
  pending?: Proposal;
  keep: () => void;
  cancelPreview: () => void;
}) {
  const scope = resolveTargets(deck, selection, slide.id, mode === "animate" ? "Animate" : "Regenerate");
  const image = mode === "add-image";
  const title = image ? imageAction(slide).title : titles[mode];
  const bounce = mode === "animate" && demo === "animate-unsupported" ? "make the bullets bounce in" : "";
  const [prompt, setText] = useState(image ? suggestImageDescription(slide) : bounce);
  function setPrompt(value: string) {
    setText(value);
    if (mode === "chat") onPrompt(value);
  }
  const [picks, setPicks] = useState<ImagePick[]>(image && demo === "add-image" ? sampleImages(prompt) : []);

  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(effectNotice(bounce));
  const willEdit = scope.disabled
    ? scope.willEdit
    : image
      ? scope.targets.map((t) => imageAction(deck.slides[t.position]).line).join(" · ")
      : mode === "animate"
        ? describeAnimations(scope.targets, animations)
        : scope.willEdit;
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
    <aside className="dialog" role="dialog" aria-label={title}>
      <div className="row">
        <h2>
          <Icon name="stars" />
          {title}
        </h2>
        <button aria-label="Close" disabled={busy} onClick={close}>
          <Icon name="x" />
        </button>
      </div>
      {mode !== "chat" && !(mode === "generate" && draft) && (
        <div className="scope">
          <strong>
            {mode === "generate" && !scope.disabled
              ? "Will add: new slide after slide " + (slide.position + 1)
              : willEdit}
          </strong>
          {selection.kind === "none" && <small>Applies to the current slide.</small>}
          {!!scope.note && <p>Skipped (locked) · {scope.note}</p>}
          <button disabled={busy} onClick={close}>
            Change selection
          </button>
        </div>
      )}
      {(draft || pending) && (
        <>
          {mode === "chat" && <p className="teacher">{prompt || "Add a recap slide after slide 6"}</p>}
          <div className="scope">
            {pending ? (
              <>
                <strong>Inserted as slide {slide.position + 1}</strong>
                <div className="row">
                  <button className="primary" onClick={keep}>
                    Keep
                  </button>
                  <button onClick={cancelPreview}>Undo</button>
                </div>
              </>
            ) : (
              draft && (
                <>
                  <strong>{proposalText(draft)}</strong>
                  {draft.kind === "add_slide" ? (
                    <div className="proposal">
                      <strong>{draft.slide.elements.find((e) => e.kind === "title")?.text}</strong>
                      <ul>
                        {draft.slide.elements
                          .filter((e) => e.kind === "bullet" || e.kind === "body")
                          .map((e) => (
                            <li key={e.id}>
                              {e.text.replace(/\[\d+\]/g, "").trimEnd()}
                              {e.text.match(/\[\d+\]/g)?.map((token, i) => (
                                <sup className="citation" key={i}>
                                  {token}
                                </sup>
                              ))}
                            </li>
                          ))}
                      </ul>
                    </div>
                  ) : (
                    draft.targets.flatMap((t) => t.elements).map((e, i) => <p key={i}>{e.text}</p>)
                  )}
                  <div className="row">
                    <button className="primary" onClick={() => apply(draft)}>
                      Insert
                    </button>
                    <button onClick={() => setDraft(undefined)}>Discard</button>
                  </div>
                </>
              )
            )}
          </div>
        </>
      )}
      {mode === "chat" && !draft && !pending && (
        <>
          <small>Knows this deck and your lesson context</small>
          <p>Ask for a new slide or a rewrite. Review the suggestion before inserting it.</p>
        </>
      )}
      {!pending && !draft && (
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
                  ? animateButtonLabel(scope.targets, animations, scope.label)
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
                  preview={animations.length > 1 ? () => preview(slideId, steps) : undefined}
                />
              ))}
              <div className="animation-footer row">
                {animations.length === 1 && (
                  <button
                    disabled={!animations[0].steps.length}
                    onClick={() => preview(animations[0].slideId, animations[0].steps)}
                  >
                    Preview
                  </button>
                )}
                <button
                  className="primary"
                  onClick={() =>
                    change((s) => {
                      const t = scope.targets.find((t) => t.slideId === s.id)!;
                      const keep = s.animations.filter((a) => !t.elements.some((e) => e.id === a.elementId));
                      return {
                        ...s,
                        animations: [...keep, ...animations.find((a) => a.slideId === s.id)!.steps],
                      };
                    })
                  }
                >
                  Apply
                </button>
              </div>
            </>
          )}
        </fieldset>
      )}
    </aside>
  );
}
