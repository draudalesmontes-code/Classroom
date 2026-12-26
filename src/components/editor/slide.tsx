"use client";

import { useLayoutEffect, useRef, useState } from "react";
import type { EditorSlide, Selection, SlideElement, ImagePick } from "@/lib/editor/types";
import { isExitEffect, playback, type AnimationStep } from "@/lib/editor/animations";
import {
  chromeShapes,
  resolveLayout,
  resolveTheme,
  SLIDE_H,
  SLIDE_W,
  textStyle,
  themeStyle,
  type DeckThemeId,
} from "@/lib/editor/themes";
import { Icon } from "../icon";
import leaf from "./Leaf_Tissue_Structure.webp";
import cell from "./Chloroplast.webp";
import overview from "./Simple_photosynthesis_overview.webp";

export function Picture({ pick }: { pick: ImagePick }) {
  const local = pick.url.startsWith("https://commons.wikimedia.org/wiki/Special:FilePath/")
    ? new Map([
        ["Leaf_Tissue_Structure.svg", leaf],
        ["Chloroplast.svg", cell],
        ["Simple_photosynthesis_overview.svg", overview],
      ]).get(pick.url.split("/").pop()!)
    : undefined;
  return <img src={local?.src || pick.url} alt={pick.alt} referrerPolicy="no-referrer" />;
}

type Controls = {
  selection: Selection;
  select: (selection: Selection) => void;
  edit: (id: string, text: string) => void;
  cite: (number: number) => void;
  sources: string[];
  panelOpen: boolean;
  target?: string[];
  floating?: string;
  regenerate: () => void;
};
type Play = { steps: AnimationStep[]; group: number; auto?: boolean; runId?: number };

function frames({ effect, direction: d }: AnimationStep): Keyframe[] {
  const edge = d || "left";
  switch (effect) {
    case "none":
    case "appear":
      return [{ opacity: 1 }, { opacity: 1 }];
    case "fade":
    case "fade-in":
      return [{ opacity: 0 }, { opacity: 1 }];
    case "fade-out":
      return [{ opacity: 1 }, { opacity: 0 }];
    case "spin":
      return [
        { transform: "rotate(" + (d === "counterclockwise" ? 360 : -360) + "deg)" },
        { transform: "rotate(0)" },
      ];
    case "zoom":
    case "zoom-in":
      return [{ transform: "scale(.15)", opacity: 0 }, { transform: "scale(1)", opacity: 1 }];
    case "zoom-out":
      return [{ transform: "scale(1)", opacity: 1 }, { transform: "scale(.15)", opacity: 0 }];
    case "fly-in-left":
      return [{ transform: "translate(-100%,0)", opacity: 0 }, { transform: "translate(0)", opacity: 1 }];
    case "fly-in-right":
      return [{ transform: "translate(100%,0)", opacity: 0 }, { transform: "translate(0)", opacity: 1 }];
    case "fly-in-top":
      return [{ transform: "translate(0,-100%)", opacity: 0 }, { transform: "translate(0)", opacity: 1 }];
    case "fly-in-bottom":
      return [{ transform: "translate(0,100%)", opacity: 0 }, { transform: "translate(0)", opacity: 1 }];
    case "fly_in":
      return [
        {
          transform:
            "translate(" +
            (edge === "left" ? "-100%,0" : edge === "right" ? "100%,0" : edge === "top" ? "0,-100%" : "0,100%") +
            ")",
          opacity: 0,
        },
        { transform: "translate(0)", opacity: 1 },
      ];
    case "wipe":
      return [
        {
          clipPath:
            "inset(" +
            (edge === "left"
              ? "0 100% 0 0"
              : edge === "right"
                ? "0 0 0 100%"
                : edge === "top"
                  ? "0 0 100% 0"
                  : "100% 0 0 0") +
            ")",
        },
        { clipPath: "inset(0)" },
      ];
  }
}

function Box({
  element: e,
  slide,
  controls: c,
  play,
  listIndex,
}: {
  element: SlideElement;
  slide: EditorSlide;
  controls?: Controls;
  play?: Play;
  listIndex?: number;
}) {
  const citations = e.kind === "image" ? [] : (e.text.match(/\[\d+\]/g) ?? []);
  const text = citations.length ? e.text.replace(/\[\d+\]/g, "").trimEnd() : e.text;
  const [editing, setEditing] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const sel = c?.selection;
  const range = sel?.kind === "text" && sel.elementId === e.id ? sel : null;
  const ids = sel?.kind === "elements" ? sel.elementIds : [];
  const chosen = !!range || ids.includes(e.id);
  const image = e.kind === "image";
  // Text boxes on this slide that are part of an "elements" selection (images are never multi-selected).
  const pickedIds =
    sel?.kind === "elements" && sel.slideId === slide.id
      ? sel.elementIds.filter((id) => slide.elements.some((item) => item.id === id && item.kind !== "image"))
      : [];
  const ticked = !image && pickedIds.includes(e.id);
  const label = e.style?.callout
    ? "Callout box"
    : e.kind === "bullet"
      ? "Bullet " + e.position
      : e.kind === "title"
        ? "Slide title"
        : e.kind;
  const steps = play && playback(play.steps, play.auto).filter((s) => s.elementId === e.id);
  const firstStep = steps?.[0];
  const lastStep = steps?.at(-1);
  const hiddenBeforeEntry = !!(firstStep && !isExitEffect(firstStep.effect) && firstStep.group > play!.group);
  const hiddenAfterExit = !!(lastStep && isExitEffect(lastStep.effect) && lastStep.group < play!.group);
  const hidden = hiddenBeforeEntry || hiddenAfterExit;
  useLayoutEffect(() => {
    const box = ref.current!.parentElement!;
    if (!play) return;
    const animations: Animation[] = [];
    for (const step of playback(play.steps, play.auto)) {
      if (step.elementId !== e.id || step.group !== play.group) continue;
      const exit = isExitEffect(step.effect);
      if (!exit && !animations.length && step.delay > 0) {
        animations.push(box.animate([{ opacity: 0 }, { opacity: 0 }], { duration: step.delay }));
      }
      animations.push(
        box.animate(frames(step), {
          duration: step.durationMs,
          delay: step.delay,
          easing: "ease-out",
          fill: exit ? "forwards" : "none",
        }),
      );
    }
    return () => animations.forEach((a) => a.cancel());
  }, [play?.group, play?.steps, play?.auto, play?.runId, e.id]);
  useLayoutEffect(() => {
    if (!editing) return;
    const node = ref.current!;
    node.innerText = text;
    node.focus();
    window.getSelection()?.selectAllChildren(node);
  }, [editing, text]);
  function select(shift = false) {
    if (!c) return;
    const next =
      shift && !image && !slide.elements.some((item) => item.kind === "image" && ids.includes(item.id))
        ? ids.includes(e.id)
          ? ids.filter((i) => i !== e.id)
          : [...ids, e.id]
        : [e.id];
    c.select(next.length ? { kind: "elements", slideId: slide.id, elementIds: next } : { kind: "none" });
  }
  function toggleTick() {
    if (!c || image) return;
    const next = pickedIds.includes(e.id) ? pickedIds.filter((id) => id !== e.id) : [...pickedIds, e.id];
    if (editing) setEditing(false);
    c.select(next.length ? { kind: "elements", slideId: slide.id, elementIds: next } : { kind: "none" });
  }
  function highlight() {
    const selection = window.getSelection();
    if (!c || !selection || selection.isCollapsed || !selection.rangeCount) return false;
    const r = selection.getRangeAt(0);
    if (!ref.current?.contains(r.commonAncestorContainer)) return false;
    const before = r.cloneRange();
    before.selectNodeContents(ref.current);
    before.setEnd(r.startContainer, r.startOffset);
    const start = before.toString().length,
      end = start + r.toString().length;
    if (end > text.length) return false;
    selection.removeAllRanges();
    c.select({ kind: "text", slideId: slide.id, elementId: e.id, start, end });
    return true;
  }
  const markers = slide.citations.filter(
    (x) => x.target === e.kind && x.targetIndex === (e.kind === "bullet" ? e.position - 1 : 0),
  );
  function cite(n: number, key: number) {
    return c ? (
      <button
        className="citation"
        key={key}
        onClick={(event) => {
          event.stopPropagation();
          c.cite(n);
        }}
      >
        [{n}]
      </button>
    ) : (
      <sup key={key}>[{n}]</sup>
    );
  }
  const targeted = c?.target?.includes(e.id);
  return (
    <div
      data-list={e.style?.listType}
      data-list-index={listIndex}
      className={
        "element " +
        e.kind +
        (e.style?.callout ? " callout" : "") +
        (chosen && !c?.panelOpen ? " chosen" : "") +
        (c?.target && !targeted ? " dim" : "") +
        (targeted ? " changing" : "")
      }
      style={{ visibility: hidden ? "hidden" : undefined }}
    >
      {c && !image && (
        <input
          type="checkbox"
          className="element-check"
          aria-label={"Select " + label}
          checked={ticked}
          onPointerDown={(ev) => ev.stopPropagation()}
          onMouseDown={(ev) => {
            ev.stopPropagation();
            // Keep focus where it is so ticking never starts or blurs text editing unexpectedly.
            ev.preventDefault();
          }}
          onClick={(ev) => {
            ev.stopPropagation();
            toggleTick();
          }}
          onChange={() => {}}
        />
      )}
      <div
        key={editing ? "edit" : "read"}
        ref={ref}
        className="box"
        style={image ? undefined : textStyle(e.style)}
        tabIndex={c ? 0 : undefined}
        role={c ? (image ? "button" : "textbox") : undefined}
        aria-label={c ? label : undefined}
        contentEditable={editing ? "plaintext-only" : false}
        suppressContentEditableWarning
        onMouseDown={(ev) => {
          if (ev.shiftKey && !editing) ev.preventDefault();
        }}
        onClick={(ev) => {
          if (!c) return;
          ev.stopPropagation();
          if (editing) return;

          if (!image && !ev.shiftKey && highlight()) return;
          if (!image && !ev.shiftKey && (chosen || ev.detail >= 2)) setEditing(true);
          select(ev.shiftKey);
        }}
        onKeyDown={(ev) => {
          if (!c) return;
          if (editing) {
            if (ev.key === "Escape") ev.currentTarget.blur();
            return;
          }
          if (ev.key === "Enter") {
            select();
            if (!image) setEditing(true);
          }
        }}
        onBlur={(ev) => {
          if (editing) {
            const value = ev.currentTarget.innerText.replace(/\[\d+\]/g, "").trimEnd();
            if (value !== text) c?.edit(e.id, [value, ...citations].filter(Boolean).join(" "));
            setEditing(false);
          }
        }}
        onMouseUp={() => {
          if (editing && highlight()) ref.current?.blur();
        }}
      >
        {editing ? null : image && slide.image ? (
          <>
            <Picture pick={slide.image} />
            <small>{slide.image.sourceLine}</small>
          </>
        ) : range ? (
          <>
            {text.slice(0, range.start)}
            <mark>{text.slice(range.start, range.end)}</mark>
            {text.slice(range.end)}
          </>
        ) : (
          <>
            {text}
            {!text && c && <span className="placeholder">Click to add {e.style?.callout ? "callout" : e.kind}</span>}
          </>
        )}
      </div>
      {!image &&
        (c && markers.length
          ? markers.map((m, i) => cite(c.sources.indexOf(m.chunkId) + 1, i))
          : citations.map((token, i) => cite(Number(token.slice(1, -1)), i)))}
      {targeted && c?.target?.[0] === e.id && <span className="badge">Will change</span>}
      {chosen && !editing && c?.floating && (range || ids.at(-1) === e.id) && (
        <button
          className="primary floating"
          onClick={(ev) => {
            ev.stopPropagation();
            c.regenerate();
          }}
        >
          <Icon name="stars" size={15} />
          {c.floating}
        </button>
      )}
    </div>
  );
}

export function Slide({ slide, theme, controls, play }: { theme?: DeckThemeId; slide: EditorSlide; controls?: Controls; play?: Play }) {
  const sheet = useRef<HTMLDivElement>(null);
  const resolvedTheme = resolveTheme(theme);
  const resolvedLayout = resolveLayout(slide);
  const shapes = chromeShapes(resolvedTheme, resolvedLayout);
  const hasMediaSlot = !!slide.image || resolvedLayout === "image-text" || resolvedLayout === "image-left";

  useLayoutEffect(() => {
    const node = sheet.current!;
    const content = node.querySelector<HTMLElement>(".columns")!;
    function fit() {
      const lines = content.querySelector<HTMLElement>(".lines")!;
      const title = node.querySelector<HTMLElement>(".title");
      lines.style.removeProperty("zoom");
      if (title) title.style.removeProperty("zoom");
      const bottom = node.getBoundingClientRect().bottom - node.clientWidth * 0.03;
      for (let scale = 0.95; scale > 0.15 && content.getBoundingClientRect().bottom > bottom; scale -= 0.05) {
        lines.style.zoom = String(scale);
        if (title) title.style.zoom = String(scale);
      }
    }
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(node);
    return () => observer.disconnect();
  }, [slide, theme, controls?.target?.length, controls?.selection.kind]);

  const box = (e: SlideElement, listIndex?: number) => (
    <Box key={e.id} element={e} slide={slide} controls={controls} play={play} listIndex={listIndex} />
  );
  const body = slide.elements.filter((e) => e.kind === "body" || e.kind === "bullet");
  return (
    <div className="slide-size">
      <div
        ref={sheet}
        data-layout={resolvedLayout}
        data-chrome={resolvedTheme.chrome}
        style={themeStyle(theme)}
        className={
          "sheet" +
          (controls ? " editable" : "") +
          (controls?.panelOpen ? " panel-open" : "") +
          (controls?.selection.kind === "elements" &&
          controls.selection.slideId === slide.id &&
          controls.selection.elementIds.length >= 1
            ? " multi-selecting"
            : "") +
          (play ? " playing" : "")
        }
        onClick={() => controls?.select({ kind: "none" })}
      >
        <div className="chrome-layer" aria-hidden="true">
          {shapes.map((shape, i) => (
            <div
              key={i}
              className="chrome-shape"
              style={{
                left: `${(shape.x / SLIDE_W) * 100}%`,
                top: `${(shape.y / SLIDE_H) * 100}%`,
                width: `${(shape.w / SLIDE_W) * 100}%`,
                height: `${(shape.h / SLIDE_H) * 100}%`,
                background: shape.fill,
                border: shape.line ? `${(shape.linePt ?? 1) * 0.08}cqw solid ${shape.line}` : undefined,
                borderRadius: shape.shape === "roundRect" ? "1.1cqw" : undefined,
              }}
            />
          ))}
        </div>
        {slide.elements.filter((e) => e.kind === "title").map((e) => box(e))}
        <div className={"columns" + (hasMediaSlot ? " illustrated" : "")}>
          <div
            className="lines"
            style={{
              fontSize:
                Math.min(
                  2.85,
                  Math.sqrt(
                    (hasMediaSlot ? 2100 : 4300) /
                      Math.max(
                        1,
                        body.reduce((n, e) => n + e.text.length, 0),
                      ),
                  ),
                ) + "cqw",
            }}
          >
            {(() => {
              let num = 0;
              return body.map((e) => {
                if (e.style?.listType === "number" && !e.style?.callout) {
                  num += 1;
                  return box(e, num);
                }
                num = 0;
                return box(e);
              });
            })()}
          </div>
          {slide.elements.filter((e) => e.kind === "image").map((e) => box(e))}
          {!slide.image && hasMediaSlot && (
            <div className="media-slot">
              <Icon name="image" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
