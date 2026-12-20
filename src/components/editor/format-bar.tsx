"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icon";
import {
  fonts,
  formatElements,
  formatTargets,
  layouts,
  resolveTheme,
  themes,
  type DeckThemeId,
  type DeckThemeSpec,
  type SlideLayoutId,
} from "@/lib/editor/themes";
import type { EditorDeck, EditorSlide, FontFamilyId, Selection, TextAlign, TextStyle } from "@/lib/editor/types";

function AlignIcon({ align }: { align: TextAlign }) {
  const w1 = 14;
  const w2 = 10;
  const w3 = 12;
  const x = (w: number) => (align === "left" ? 1 : align === "right" ? 15 - w : (16 - w) / 2);
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x={x(w1)} y="2.5" width={w1} height="2" rx="1" fill="currentColor" />
      <rect x={x(w2)} y="7" width={w2} height="2" rx="1" fill="currentColor" />
      <rect x={x(w3)} y="11.5" width={w3} height="2" rx="1" fill="currentColor" />
    </svg>
  );
}

function ThemeMiniPreview({ spec }: { spec: DeckThemeSpec }) {
  return (
    <span
      className="theme-preview"
      style={{
        background: spec.chrome === "framed-card" ? spec.surface : spec.background,
        borderColor: spec.border,
      }}
      aria-hidden="true"
    >
      {spec.chrome === "top-band" && (
        <span className="tp-bar" style={{ top: 0, left: 0, right: 0, height: 6, background: spec.accent }} />
      )}
      {spec.chrome === "left-rail" && (
        <span className="tp-bar" style={{ top: 0, bottom: 0, left: 0, width: 7, background: spec.accent }} />
      )}
      {spec.chrome === "framed-card" && (
        <span
          className="tp-frame"
          style={{ background: spec.background, borderColor: spec.border }}
        >
          <span className="tp-bar" style={{ top: 0, left: 8, width: 22, height: 3, background: spec.accent }} />
        </span>
      )}
      {spec.chrome === "split-header" && (
        <>
          <span className="tp-bar" style={{ top: 0, left: 0, right: 0, height: 18, background: spec.surface }} />
          <span className="tp-bar" style={{ top: 18, left: 0, right: 0, height: 2, background: spec.accent }} />
        </>
      )}
      {spec.chrome === "bottom-bar" && (
        <>
          <span className="tp-bar" style={{ bottom: 5, left: 8, right: 8, height: 1.5, background: spec.border }} />
          <span className="tp-bar" style={{ bottom: 4, right: 8, width: 16, height: 3.5, background: spec.accent }} />
        </>
      )}
      {spec.chrome === "corner-tab" && (
        <>
          <span className="tp-bar" style={{ top: 0, left: 10, width: 24, height: 5, background: spec.accent }} />
          <span className="tp-bar" style={{ bottom: 0, left: 0, right: 0, height: 4, background: spec.surface }} />
        </>
      )}
      <span className="tp-content">
        <span className="tp-title" style={{ color: spec.ink, fontFamily: spec.heading }}>
          Aa
        </span>
        <span className="tp-lines">
          <span style={{ background: spec.ink, width: "78%" }} />
          <span style={{ background: spec.muted, width: "62%" }} />
          <span style={{ background: spec.accent, width: "44%" }} />
        </span>
      </span>
    </span>
  );
}

const themeEntries = Object.entries(themes) as [DeckThemeId, DeckThemeSpec][];
const fontEntries = Object.entries(fonts) as [FontFamilyId, readonly [string, string, string]][];

export function FormatBar({
  deck,
  slide,
  selection,
  disabled,
  change,
  setTheme,
}: {
  deck: EditorDeck;
  slide: EditorSlide;
  selection: Selection;
  disabled: boolean;
  change: (patch: Partial<EditorSlide>) => void;
  setTheme: (theme: DeckThemeId) => void;
}) {
  const [openMenu, setOpenMenu] = useState<"themes" | "fonts" | null>(null);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openMenu) return;
    function onPointerDown(ev: MouseEvent) {
      if (barRef.current && !barRef.current.contains(ev.target as Node)) {
        setOpenMenu(null);
      }
    }
    function onKeyDown(ev: KeyboardEvent) {
      if (ev.key === "Escape") setOpenMenu(null);
    }
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [openMenu]);

  const activeThemeId: DeckThemeId = deck.theme ?? "garden";
  const activeTheme = resolveTheme(activeThemeId);
  const targets = formatTargets(slide, selection);
  const style = targets[0]?.style;
  const size = style?.fontSize ?? 100;
  const format = (patch: TextStyle) => change({ elements: formatElements(slide, selection, patch) });
  const bodyTargets = targets.filter((e) => e.kind === "body" || e.kind === "bullet");
  const allCallout = bodyTargets.length > 0 && bodyTargets.every((e) => !!e.style?.callout);
  const currentFontLabel = style?.fontFamily && fonts[style.fontFamily] ? fonts[style.fontFamily][1] : "Theme font";
  const currentFontStack = style?.fontFamily && fonts[style.fontFamily] ? fonts[style.fontFamily][0] : activeTheme.body;

  return (
    <div ref={barRef} className="tools format" role="group" aria-label="Slide design and text formatting">
      <div className="picker-anchor">
        <button
          type="button"
          className="picker-trigger"
          disabled={disabled}
          aria-expanded={openMenu === "themes"}
          aria-haspopup="listbox"
          onClick={() => setOpenMenu((cur) => (cur === "themes" ? null : "themes"))}
        >
          <span
            className="swatch-dot"
            style={{ background: activeTheme.background, borderColor: activeTheme.accent }}
            aria-hidden="true"
          >
            <span style={{ background: activeTheme.accent }} />
          </span>
          <span>
            Templates ({themeEntries.length}): <strong>{activeTheme.name}</strong>
          </span>
          <Icon name="chevron" size={14} />
        </button>
        {openMenu === "themes" && (
          <div className="picker-popover theme-gallery" role="listbox" aria-label="Design templates">
            <div className="picker-head">
              <strong>Design templates ({themeEntries.length})</strong>
              <span>PowerPoint &amp; Google Slides ready</span>
            </div>
            <div className="theme-grid">
              {themeEntries.map(([id, spec]) => {
                const active = id === activeThemeId;
                return (
                  <button
                    key={id}
                    type="button"
                    role="option"
                    aria-selected={active}
                    className={"theme-card" + (active ? " active" : "")}
                    onClick={() => {
                      setTheme(id);
                      setOpenMenu(null);
                    }}
                  >
                    <ThemeMiniPreview spec={spec} />
                    <span className="theme-card-name">
                      {spec.name}
                      {active && <Icon name="check" size={14} />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <label>
        Layout{" "}
        <select
          disabled={disabled}
          value={slide.layout ?? "title-bullets"}
          onChange={(e) => change({ layout: e.target.value as SlideLayoutId })}
        >
          {Object.entries(layouts).map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <i />
      <fieldset disabled={disabled || !targets.length}>
        <div className="picker-anchor">
          <button
            type="button"
            className="picker-trigger font-trigger"
            aria-label="Font family"
            aria-expanded={openMenu === "fonts"}
            aria-haspopup="listbox"
            disabled={disabled || !targets.length}
            style={{ fontFamily: currentFontStack }}
            onClick={() => setOpenMenu((cur) => (cur === "fonts" ? null : "fonts"))}
          >
            <span>{currentFontLabel}</span>
            <Icon name="chevron" size={14} />
          </button>
          {openMenu === "fonts" && (
            <div className="picker-popover font-gallery" role="listbox" aria-label="Font family">
              <div className="picker-head">
                <strong>Fonts ({fontEntries.length})</strong>
                <span>Matches PowerPoint &amp; Slides</span>
              </div>
              <div className="font-list">
                <button
                  type="button"
                  role="option"
                  aria-selected={!style?.fontFamily}
                  className={"font-option" + (!style?.fontFamily ? " active" : "")}
                  style={{ fontFamily: activeTheme.body }}
                  onClick={() => {
                    format({ fontFamily: undefined });
                    setOpenMenu(null);
                  }}
                >
                  <span>Theme font ({activeTheme.pptxBody})</span>
                  {!style?.fontFamily && <Icon name="check" size={14} />}
                </button>
                {fontEntries.map(([id, [stack, name]]) => {
                  const active = style?.fontFamily === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="option"
                      aria-selected={active}
                      className={"font-option" + (active ? " active" : "")}
                      style={{ fontFamily: stack }}
                      onClick={() => {
                        format({ fontFamily: id });
                        setOpenMenu(null);
                      }}
                    >
                      <span>{name}</span>
                      {active && <Icon name="check" size={14} />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
        <button aria-label="Decrease font size" disabled={size <= 70} onClick={() => format({ fontSize: size - 10 })}>
          −
        </button>
        <output>{size}%</output>
        <button aria-label="Increase font size" disabled={size >= 160} onClick={() => format({ fontSize: size + 10 })}>
          +
        </button>
        {(["bold", "italic", "underline", "highlight"] as const).map((key, index) => {
          const active = targets.length > 0 && targets.every((e) => e.style?.[key] ?? (key === "bold" && e.kind === "title"));
          const label = key[0].toUpperCase() + key.slice(1);
          return (
            <button
              key={key}
              aria-label={label}
              title={label}
              aria-pressed={active}
              onClick={() => format({ [key]: !active })}
            >
              {["B", "I", "U", "Highlight"][index]}
            </button>
          );
        })}
        <i />
        {(["left", "center", "right"] as const).map((align) => {
          const active = targets.length > 0 && targets.every((e) => e.style?.align === align);
          const label = "Align " + align;
          return (
            <button
              key={align}
              aria-label={label}
              title={label}
              aria-pressed={active}
              onClick={() => format({ align: active ? undefined : align })}
            >
              <AlignIcon align={align} />
            </button>
          );
        })}
        <button
          aria-label="Callout box"
          title="Style as callout box"
          disabled={!bodyTargets.length}
          aria-pressed={allCallout}
          onClick={() =>
            change({
              elements: slide.elements.map((e) =>
                bodyTargets.includes(e) ? { ...e, style: { ...e.style, callout: !allCallout } } : e,
              ),
            })
          }
        >
          Callout
        </button>
      </fieldset>
      <small>
        {!targets.length
          ? "Select text"
          : selection.kind === "elements" || selection.kind === "text"
            ? "Selected text boxes"
            : "All slide text"}
      </small>
    </div>
  );
}
