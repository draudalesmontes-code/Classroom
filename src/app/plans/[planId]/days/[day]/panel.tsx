import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icon";
import { Steps } from "@/components/editor/steps";
import { Picture } from "@/components/editor/slide";
import { effectNotice, type AnimationStep } from "@/lib/editor/animations";
import { proposalText, type Proposal } from "@/lib/editor/chat";
import {
  DEFAULT_UPLOAD_SOURCE,
  documentImagePick,
  imageAction,
  imageAllowance,
  MONTHLY_IMAGES,
  suggestImageDescription,
  uploadedImage,
  withImage,
} from "@/lib/editor/images";
import { prepareUploadedImage } from "@/lib/editor/upload-image";
import type { DocumentImage, EditorDeck, EditorSlide, ImagePick, Selection } from "@/lib/editor/types";
import { animateButtonLabel, describeAnimations, resolveTargets } from "@/lib/editor/targets";
import { ask, extractDocumentImagesFromFile, type Operation, type Route } from "./editor-actions";

const titles = {
  regen: "Regenerate",
  animate: "Animate",
  chat: "Ask Homeroom",
  generate: "Generate with AI",
  "add-image": "Add image",
};
export type Mode = keyof typeof titles;
type ImageTab = "upload" | "ai" | "documents";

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
  documentImages = [],
  documentImagesLoading = false,
  onLoadDocumentImages,
  onAddDocumentImages,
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
  documentImages?: DocumentImage[];
  documentImagesLoading?: boolean;
  onLoadDocumentImages?: () => void;
  onAddDocumentImages?: (images: DocumentImage[]) => void;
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

  // Image picker tab state
  const [imageTab, setImageTab] = useState<ImageTab>("upload");
  const [uploadPreview, setUploadPreview] = useState<{ url: string; filename: string } | null>(null);
  const [uploadSource, setUploadSource] = useState(DEFAULT_UPLOAD_SOURCE);
  const [uploadAlt, setUploadAlt] = useState("");
  const [aiPreview, setAiPreview] = useState<ImagePick | null>(null);
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [docSource, setDocSource] = useState("");
  const [docAlt, setDocAlt] = useState("");
  const [docExtracting, setDocExtracting] = useState(false);

  const uploadInputRef = useRef<HTMLInputElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);

  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(effectNotice(bounce));

  const loadedDocsRef = useRef(false);
  useEffect(() => {
    if (image && imageTab === "documents" && !loadedDocsRef.current) {
      loadedDocsRef.current = true;
      onLoadDocumentImages?.();
    }
  }, [image, imageTab, onLoadDocumentImages]);

  const selectedDoc = documentImages.find((d) => d.id === selectedDocId) ?? null;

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

  async function handleUploadFile(file: File | undefined) {
    if (!file) return;
    setMessage("");
    setBusy(true);
    try {
      const prepared = await prepareUploadedImage(file);
      setUploadPreview({ url: prepared.url, filename: file.name });
      setUploadAlt(prepared.alt);
      setUploadSource(DEFAULT_UPLOAD_SOURCE);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not load that image.");
    } finally {
      setBusy(false);
      if (uploadInputRef.current) uploadInputRef.current.value = "";
    }
  }

  async function handlePickPdf(file: File | undefined) {
    if (!file) return;
    setMessage("");
    setDocExtracting(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await extractDocumentImagesFromFile(form, !route);
      if (res.error) setMessage(res.error);
      if (res.images.length) {
        onAddDocumentImages?.(res.images);
        const first = res.images[0]!;
        setSelectedDocId(first.id);
        setDocSource(first.sourceLine);
        setDocAlt(first.alt);
      }
    } catch {
      setMessage("Could not extract images from that PDF. Please try again.");
    } finally {
      setDocExtracting(false);
      if (pdfInputRef.current) pdfInputRef.current.value = "";
    }
  }

  function selectDocumentImage(doc: DocumentImage) {
    setSelectedDocId(doc.id);
    setDocSource(doc.sourceLine);
    setDocAlt(doc.alt);
    setMessage("");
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
      if (result.image) {
        setLeft(result.left);
        setAiPreview(result.image);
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

  const label =
    mode === "animate"
      ? "Describe the animation"
      : mode === "chat"
        ? "Ask about this deck"
        : mode === "generate"
          ? "Describe the new slide"
          : "What would you like to change?";
  const insertVerb = slide.image ? "Replace image" : "Add to slide";

  const canClose = !busy && !docExtracting;
  return (
    <>
      <div
        className="dialog-backdrop"
        aria-hidden="true"
        onMouseDown={(e) => {
          e.stopPropagation();
          if (canClose) close();
        }}
      />
      <aside
        className="dialog"
        role="dialog"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
      >
      <div className="row">
        <h2>
          <Icon name={image ? "image" : "stars"} />
          {title}
        </h2>
        <button aria-label="Close" disabled={busy || docExtracting} onClick={close}>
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
          <button disabled={busy || docExtracting} onClick={close}>
            Change selection
          </button>
        </div>
      )}

      {image && (
        <div className="image-picker">
          <div className="image-tabs" role="tablist" aria-label="Image source">
            <button
              type="button"
              role="tab"
              aria-selected={imageTab === "upload"}
              className={"image-tab" + (imageTab === "upload" ? " active" : "")}
              disabled={busy || docExtracting}
              onClick={() => {
                setImageTab("upload");
                setMessage("");
              }}
            >
              <Icon name="upload" size={16} />
              Upload
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={imageTab === "ai"}
              className={"image-tab" + (imageTab === "ai" ? " active" : "")}
              disabled={busy || docExtracting}
              onClick={() => {
                setImageTab("ai");
                setMessage("");
              }}
            >
              <Icon name="stars" size={16} />
              Generate
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={imageTab === "documents"}
              className={"image-tab" + (imageTab === "documents" ? " active" : "")}
              disabled={busy || docExtracting}
              onClick={() => {
                setImageTab("documents");
                setMessage("");
              }}
            >
              <Icon name="document" size={16} />
              From docs
            </button>
          </div>

          <fieldset aria-busy={busy || docExtracting} disabled={busy || docExtracting || scope.disabled}>
            {imageTab === "upload" && (
              <>
                <input
                  ref={uploadInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  hidden
                  onChange={(ev) => handleUploadFile(ev.target.files?.[0])}
                />
                {!uploadPreview ? (
                  <button
                    type="button"
                    className="upload-drop"
                    onClick={() => uploadInputRef.current?.click()}
                  >
                    <Icon name="upload" size={26} />
                    <strong>Choose an image from your computer</strong>
                    <small>PNG, JPEG, WebP, or GIF · up to 5 MB</small>
                  </button>
                ) : (
                  <>
                    <div className="image-preview">
                      <img src={uploadPreview.url} alt={uploadAlt || "Preview"} />
                      <small>{uploadPreview.filename}</small>
                    </div>
                    <label className="image-field">
                      Source / credit
                      <input
                        type="text"
                        value={uploadSource}
                        onChange={(ev) => setUploadSource(ev.target.value)}
                        placeholder={DEFAULT_UPLOAD_SOURCE}
                        maxLength={300}
                      />
                      <small>Shown beneath the image on your slide.</small>
                    </label>
                    <label className="image-field">
                      Alt text (optional)
                      <input
                        type="text"
                        value={uploadAlt}
                        onChange={(ev) => setUploadAlt(ev.target.value)}
                        placeholder="Describe the image for screen readers"
                        maxLength={300}
                      />
                    </label>
                    <div className="row">
                      <button
                        type="button"
                        className="primary"
                        onClick={() => insert(uploadedImage(uploadPreview.url, uploadAlt, uploadSource))}
                      >
                        {insertVerb}
                      </button>
                      <button type="button" onClick={() => uploadInputRef.current?.click()}>
                        Choose another
                      </button>
                    </div>
                  </>
                )}
              </>
            )}

            {imageTab === "ai" && (
              <>
                <label>
                  Describe the illustration
                  <textarea
                    autoFocus
                    value={prompt}
                    onChange={(ev) => setPrompt(ev.target.value)}
                    placeholder="A clear classroom diagram showing…"
                  />
                </label>
                <strong>{imageAllowance(MONTHLY_IMAGES - left).label}</strong>
                {aiPreview ? (
                  <>
                    <div className="image-preview">
                      <Picture pick={aiPreview} />
                      <small>{aiPreview.sourceLine}</small>
                    </div>
                    <div className="row">
                      <button type="button" className="primary" onClick={() => insert(aiPreview)}>
                        Use on slide
                      </button>
                      <button
                        type="button"
                        disabled={!left || !prompt.trim()}
                        onClick={() => run("illustrate")}
                      >
                        {busy ? "Generating…" : "Generate another"}
                      </button>
                    </div>
                  </>
                ) : (
                  <button
                    type="button"
                    className="primary"
                    disabled={scope.disabled || !left || !prompt.trim()}
                    onClick={() => run("illustrate")}
                  >
                    {busy ? "Generating illustration…" : "Generate illustration"}
                  </button>
                )}
                <small>Creates 1 illustration per click. Homeroom never uses your uploaded images to train or make new ones.</small>
              </>
            )}

            {imageTab === "documents" && (
              <>
                <input
                  ref={pdfInputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  hidden
                  onChange={(ev) => handlePickPdf(ev.target.files?.[0])}
                />
                {documentImagesLoading ? (
                  <p className="empty-docs">Checking your attached documents for images…</p>
                ) : documentImages.length > 0 ? (
                  <>
                    <div className="doc-grid">
                      {documentImages.map((doc) => (
                        <button
                          type="button"
                          key={doc.id}
                          className={"doc-thumb" + (selectedDoc?.id === doc.id ? " active" : "")}
                          onClick={() => selectDocumentImage(doc)}
                        >
                          <img src={doc.url} alt={doc.alt} />
                          <span>
                            {doc.filename}
                            {doc.pageNumber ? ` · p. ${doc.pageNumber}` : ""}
                          </span>
                        </button>
                      ))}
                    </div>
                    {selectedDoc && (
                      <>
                        <label className="image-field">
                          Source / credit
                          <input
                            type="text"
                            value={docSource}
                            onChange={(ev) => setDocSource(ev.target.value)}
                            placeholder={selectedDoc.sourceLine}
                            maxLength={300}
                          />
                        </label>
                        <label className="image-field">
                          Alt text (optional)
                          <input
                            type="text"
                            value={docAlt}
                            onChange={(ev) => setDocAlt(ev.target.value)}
                            placeholder={selectedDoc.alt}
                            maxLength={300}
                          />
                        </label>
                        <button
                          type="button"
                          className="primary"
                          onClick={() => insert(documentImagePick(selectedDoc, docSource, docAlt))}
                        >
                          {insertVerb}
                        </button>
                      </>
                    )}
                  </>
                ) : (
                  <div className="empty-docs">
                    <p>No images from attached documents yet.</p>
                    <small>
                      Attach a PDF when building your lesson, or pick a PDF below to pull figures from it.
                    </small>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => pdfInputRef.current?.click()}
                  disabled={docExtracting}
                >
                  <Icon name="document" size={16} />
                  {docExtracting ? "Reading PDF…" : "Pick a PDF to extract images"}
                </button>
              </>
            )}

            {!!message && <div aria-live="polite" className="panel-message">{message}</div>}
          </fieldset>
        </div>
      )}

      {!image && (draft || pending) && (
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
      {!image && mode === "chat" && !draft && !pending && (
        <>
          <small>Knows this deck and your lesson context</small>
          <p>Ask for a new slide or a rewrite. Review the suggestion before inserting it.</p>
        </>
      )}
      {!image && !pending && !draft && (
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
            onClick={() => run(mode)}
          >
            {busy
              ? "Working…"
              : mode === "animate"
                ? animateButtonLabel(scope.targets, animations, scope.label)
                : mode === "chat"
                  ? "Send"
                  : mode === "regen"
                    ? scope.label
                    : "Generate"}
          </button>
          <div aria-live="polite">{message}</div>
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
                    type="button"
                    disabled={!animations[0].steps.length}
                    onClick={() => preview(animations[0].slideId, animations[0].steps)}
                  >
                    <Icon name="play" size={15} />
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
    </>
  );
}
