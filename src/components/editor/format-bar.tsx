"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "@/components/icon";
import {
  FONT_SIZE_PRESETS,
  fonts,
  formatElements,
  formatTargets,
  HIGHLIGHT_SWATCHES,
  layouts,
  resolveFontSizePt,
  resolveLayout,
  resolveTheme,
  TEXT_COLOR_SWATCHES,
  themes,
  type DeckThemeId,
  type DeckThemeSpec,
  type SlideLayoutId,
} from "@/lib/editor/themes";
import type { EditorDeck, EditorSlide, FontFamilyId, ListType, Selection, TextAlign, TextStyle } from "@/lib/editor/types";

export type FormatMenuId =
  | "themes"
  | "layouts"
  | "fonts"
  | "font-size"
  | "text-color"
  | "highlight-color"
  | "add-element"
  | null;

function AlignIcon({ align }: { align: TextAlign }) {
  const w1 = 14;
  const w2 = 10;
  const w3 = 12;
  const x = (w: number) => (align === "left" ? 1 : align === "right" ? 15 - w : (16 - w) / 2);
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x={x(w1)} y="2.5" width={w1} height="2" rx="1" fill="currentColor" />
      <rect x={x(w2)} y="7" width={w2} height="2" rx="1" fill="currentColor" />
      <rect x={x(w3)} y="11.5" width={w3} height="2" rx="1" fill="currentColor" />
    </svg>
  );
}

function BulletListIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="2.5" cy="3.5" r="1.3" fill="currentColor" />
      <rect x="5.5" y="2.6" width="9" height="1.8" rx="0.9" fill="currentColor" />
      <circle cx="2.5" cy="8" r="1.3" fill="currentColor" />
      <rect x="5.5" y="7.1" width="9" height="1.8" rx="0.9" fill="currentColor" />
      <circle cx="2.5" cy="12.5" r="1.3" fill="currentColor" />
      <rect x="5.5" y="11.6" width="9" height="1.8" rx="0.9" fill="currentColor" />
    </svg>
  );
}

function NumberListIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <text x="1" y="5" fontSize="5" fontWeight="800" fill="currentColor" fontFamily="Arial, sans-serif">
        1
      </text>
      <rect x="6" y="2.6" width="8.5" height="1.8" rx="0.9" fill="currentColor" />
      <text x="1" y="9.5" fontSize="5" fontWeight="800" fill="currentColor" fontFamily="Arial, sans-serif">
        2
      </text>
      <rect x="6" y="7.1" width="8.5" height="1.8" rx="0.9" fill="currentColor" />
      <text x="1" y="14" fontSize="5" fontWeight="800" fill="currentColor" fontFamily="Arial, sans-serif">
        3
      </text>
      <rect x="6" y="11.6" width="8.5" height="1.8" rx="0.9" fill="currentColor" />
    </svg>
  );
}

function TextColorIcon({ color }: { color: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M4.2 11.2 7.5 2.4h1l3.3 8.8h-1.6l-.7-2H6.5l-.7 2H4.2Zm2.8-3.4h2L8 4.6 7 7.8Z" fill="currentColor" />
      <rect x="2" y="12.6" width="12" height="2.4" rx="1" fill={color} stroke="rgba(0,0,0,0.22)" strokeWidth="0.5" />
    </svg>
  );
}

function HighlightIcon({ color }: { color?: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M9.7 2.3 13 5.6 6.8 11.8H3.5V8.5L9.7 2.3Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <rect
        x="2"
        y="12.8"
        width="12"
        height="2.2"
        rx="1"
        fill={color || "transparent"}
        stroke={color ? "rgba(0,0,0,0.2)" : "currentColor"}
        strokeWidth={color ? "0.5" : "1"}
      />
    </svg>
  );
}

function StrikethroughIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <text x="4.2" y="12" fontSize="11.5" fontWeight="800" fill="currentColor" fontFamily="Arial, sans-serif">
        S
      </text>
      <rect x="2" y="7.4" width="12" height="1.5" rx="0.75" fill="currentColor" />
    </svg>
  );
}

function CalloutIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="1.5" y="2.5" width="13" height="11" rx="2" stroke="currentColor" strokeWidth="1.5" />
      <rect x="1.5" y="2.5" width="3" height="11" rx="1" fill="currentColor" />
      <rect x="6.5" y="5.5" width="6" height="1.6" rx="0.8" fill="currentColor" />
      <rect x="6.5" y="9" width="4.5" height="1.6" rx="0.8" fill="currentColor" />
    </svg>
  );
}

function LayoutTriggerIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="1.5" y="2.5" width="13" height="11" rx="2" stroke="currentColor" strokeWidth="1.5" />
      <line x1="1.5" y1="6.5" x2="14.5" y2="6.5" stroke="currentColor" strokeWidth="1.4" />
      <line x1="8" y1="6.5" x2="8" y2="13.5" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}

/** Viewport-safe anchored popover that never overflows past left, right, or bottom edges. */
function AnchoredPopover({
  className,
  role = "listbox",
  ariaLabel,
  children,
}: {
  className: string;
  role?: string;
  ariaLabel: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [shiftX, setShiftX] = useState(0);
  const [maxH, setMaxH] = useState<number | undefined>(undefined);

  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const rect = node.getBoundingClientRect();
    const pad = 12;
    let dx = 0;
    if (rect.right > window.innerWidth - pad) {
      dx = window.innerWidth - pad - rect.right;
    }
    if (rect.left + dx < pad) {
      dx = pad - rect.left;
    }
    setShiftX(Math.round(dx));
    const availableH = Math.max(200, Math.floor(window.innerHeight - rect.top - pad));
    setMaxH(availableH);
  }, []);

  return (
    <div
      ref={ref}
      className={"picker-popover " + className}
      role={role}
      aria-label={ariaLabel}
      style={{
        transform: shiftX ? `translateX(${shiftX}px)` : undefined,
        maxHeight: maxH ? `${maxH}px` : undefined,
      }}
      onClick={(e) => e.stopPropagation()}
    >
      {children}
    </div>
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
        <span className="tp-frame" style={{ background: spec.background, borderColor: spec.border }}>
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

function LayoutMiniPreview({ id, spec }: { id: SlideLayoutId; spec: DeckThemeSpec }) {
  return (
    <span
      className="layout-preview"
      style={{ background: spec.background, borderColor: spec.border }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 160 90" width="100%" height="100%" style={{ display: "block" }}>
        <rect x="0" y="0" width="160" height="90" fill={spec.background} />
        {id === "title-cover" && (
          <>
            <rect x="34" y="28" width="92" height="10" rx="3" fill={spec.ink} />
            <rect x="66" y="44" width="28" height="3.5" rx="1.75" fill={spec.accent} />
            <rect x="46" y="54" width="68" height="5" rx="2.5" fill={spec.muted} opacity="0.75" />
          </>
        )}
        {id === "section-divider" && (
          <>
            <rect x="0" y="0" width="10" height="90" fill={spec.accent} />
            <rect x="22" y="30" width="90" height="10" rx="3" fill={spec.accent} />
            <rect x="22" y="47" width="68" height="5" rx="2.5" fill={spec.muted} opacity="0.8" />
          </>
        )}
        {id === "title-bullets" && (
          <>
            <rect x="14" y="13" width="82" height="8" rx="2.5" fill={spec.ink} />
            <rect x="14" y="25" width="22" height="2.5" rx="1.2" fill={spec.accent} />
            {[36, 51, 66].map((y, idx) => (
              <g key={y}>
                <circle cx="18" cy={y + 3} r="2.6" fill={spec.accent} />
                <rect x="26" y={y} width={idx === 1 ? 94 : 112} height="5.5" rx="2.5" fill={spec.muted} opacity="0.8" />
              </g>
            ))}
          </>
        )}
        {id === "two-column" && (
          <>
            <rect x="14" y="12" width="76" height="7.5" rx="2.5" fill={spec.ink} />
            <rect x="14" y="26" width="62" height="52" rx="5" fill={spec.surface} stroke={spec.border} strokeWidth="1.5" />
            <rect x="84" y="26" width="62" height="52" rx="5" fill={spec.surface} stroke={spec.border} strokeWidth="1.5" />
            {[36, 48, 60].map((y) => (
              <g key={y}>
                <rect x="22" y={y} width="44" height="4.5" rx="2" fill={spec.muted} opacity="0.8" />
                <rect x="92" y={y} width="44" height="4.5" rx="2" fill={spec.muted} opacity="0.8" />
              </g>
            ))}
          </>
        )}
        {id === "three-cards" && (
          <>
            <rect x="14" y="12" width="76" height="7.5" rx="2.5" fill={spec.ink} />
            {[14, 60, 106].map((x) => (
              <g key={x}>
                <rect x={x} y="27" width="40" height="51" rx="5" fill={spec.surface} stroke={spec.border} strokeWidth="1.4" />
                <rect x={x + 4} y="27" width="32" height="4" rx="1.5" fill={spec.accent} />
                <rect x={x + 6} y="40" width="28" height="4.5" rx="2" fill={spec.ink} opacity="0.8" />
                <rect x={x + 6} y="50" width="24" height="4" rx="2" fill={spec.muted} opacity="0.7" />
                <rect x={x + 6} y="59" width="20" height="4" rx="2" fill={spec.muted} opacity="0.6" />
              </g>
            ))}
          </>
        )}
        {id === "big-stat" && (
          <>
            <rect x="14" y="12" width="76" height="7.5" rx="2.5" fill={spec.ink} />
            <rect x="14" y="26" width="56" height="52" rx="6" fill={spec.accentSoft} stroke={spec.border} strokeWidth="1.5" />
            <rect x="20" y="26" width="44" height="4" rx="1.5" fill={spec.accent} />
            <text x="42" y="59" textAnchor="middle" fontSize="18" fontWeight="900" fill={spec.accent} fontFamily="Arial, sans-serif">
              72%
            </text>
            {[34, 48, 62].map((y, idx) => (
              <g key={y}>
                <circle cx="82" cy={y + 2.5} r="2.2" fill={spec.accent} />
                <rect x="89" y={y} width={idx === 1 ? 48 : 56} height="5" rx="2" fill={spec.muted} opacity="0.8" />
              </g>
            ))}
          </>
        )}
        {id === "callout-quote" && (
          <>
            <rect x="52" y="13" width="56" height="5" rx="2" fill={spec.muted} opacity="0.75" />
            <rect x="18" y="25" width="124" height="48" rx="6" fill={spec.accentSoft} stroke={spec.border} strokeWidth="1.5" />
            <rect x="18" y="25" width="6" height="48" rx="2" fill={spec.accent} />
            <rect x="38" y="39" width="84" height="7" rx="3" fill={spec.accent} />
            <rect x="48" y="53" width="64" height="5" rx="2" fill={spec.muted} opacity="0.8" />
          </>
        )}
        {id === "steps" && (
          <>
            <rect x="14" y="12" width="76" height="7.5" rx="2.5" fill={spec.ink} />
            <rect x="14" y="26" width="132" height="52" rx="6" fill={spec.surface} stroke={spec.border} strokeWidth="1.4" />
            {[35, 51, 67].map((y, idx) => (
              <g key={y}>
                <circle cx="28" cy={y + 2} r="5.5" fill={spec.accent} />
                <text x="28" y={y + 4.3} textAnchor="middle" fontSize="7" fontWeight="800" fill={spec.onAccent} fontFamily="Arial, sans-serif">
                  {idx + 1}
                </text>
                <rect x="40" y={y - 1} width={idx === 1 ? 82 : 94} height="5.5" rx="2.5" fill={spec.muted} opacity="0.85" />
              </g>
            ))}
          </>
        )}
        {id === "image-text" && (
          <>
            <rect x="14" y="12" width="76" height="7.5" rx="2.5" fill={spec.ink} />
            {[32, 46, 60].map((y, idx) => (
              <g key={y}>
                <circle cx="17" cy={y + 2.5} r="2.2" fill={spec.accent} />
                <rect x="24" y={y} width={idx === 1 ? 48 : 56} height="5" rx="2" fill={spec.muted} opacity="0.85" />
              </g>
            ))}
            <rect x="88" y="26" width="58" height="50" rx="5" fill={spec.surface} stroke={spec.accent} strokeWidth="1.4" strokeDasharray="3 2" />
            <circle cx="104" cy="40" r="4" fill={spec.accent} opacity="0.7" />
            <path d="M94 68 L110 50 L121 61 L130 53 L140 68 Z" fill={spec.accent} opacity="0.45" />
          </>
        )}
        {id === "image-left" && (
          <>
            <rect x="14" y="12" width="76" height="7.5" rx="2.5" fill={spec.ink} />
            <rect x="14" y="26" width="58" height="50" rx="5" fill={spec.surface} stroke={spec.accent} strokeWidth="1.4" strokeDasharray="3 2" />
            <circle cx="30" cy="40" r="4" fill={spec.accent} opacity="0.7" />
            <path d="M20 68 L36 50 L47 61 L56 53 L66 68 Z" fill={spec.accent} opacity="0.45" />
            {[32, 46, 60].map((y, idx) => (
              <g key={y}>
                <circle cx="84" cy={y + 2.5} r="2.2" fill={spec.accent} />
                <rect x="91" y={y} width={idx === 1 ? 46 : 54} height="5" rx="2" fill={spec.muted} opacity="0.85" />
              </g>
            ))}
          </>
        )}
      </svg>
    </span>
  );
}

const themeEntries = Object.entries(themes) as [DeckThemeId, DeckThemeSpec][];
const layoutEntries = Object.entries(layouts) as [SlideLayoutId, string][];
const fontEntries = Object.entries(fonts) as [FontFamilyId, readonly [string, string, string]][];

export function FormatBar({
  deck,
  slide,
  selection,
  disabled,
  change,
  setTheme,
  openMenu: controlledMenu,
  setOpenMenu: controlledSetMenu,
  onAddElement,
}: {
  deck: EditorDeck;
  slide: EditorSlide;
  selection: Selection;
  disabled: boolean;
  change: (patch: Partial<EditorSlide>) => void;
  setTheme: (theme: DeckThemeId) => void;
  openMenu?: FormatMenuId;
  setOpenMenu?: (next: FormatMenuId) => void;
  onAddElement?: (kind: "bullet" | "body", callout?: boolean) => void;
}) {
  const [localMenu, setLocalMenu] = useState<FormatMenuId>(null);
  const openMenu = controlledMenu !== undefined ? controlledMenu : localMenu;
  const setOpenMenu = controlledSetMenu ?? setLocalMenu;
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
  }, [openMenu, setOpenMenu]);

  const activeThemeId: DeckThemeId = deck.theme ?? "garden";
  const activeTheme = resolveTheme(activeThemeId);
  const activeLayoutId: SlideLayoutId = resolveLayout(slide);
  const targets = formatTargets(slide, selection);
  const primary = targets[0];
  const style = primary?.style;
  const defaultPt = primary?.kind === "title" ? 32 : 18;
  const currentPt = resolveFontSizePt(style?.fontSize, defaultPt);
  const [sizeInput, setSizeInput] = useState(String(currentPt));

  useEffect(() => {
    setSizeInput(String(currentPt));
  }, [currentPt, primary?.id, slide.id]);

  const format = (patch: TextStyle) => change({ elements: formatElements(slide, selection, patch) });
  const bodyTargets = targets.filter((e) => e.kind === "body" || e.kind === "bullet");
  const allCallout = bodyTargets.length > 0 && bodyTargets.every((e) => !!e.style?.callout);
  const currentFontLabel = style?.fontFamily && fonts[style.fontFamily] ? fonts[style.fontFamily][1] : "Theme font";
  const currentFontStack = style?.fontFamily && fonts[style.fontFamily] ? fonts[style.fontFamily][0] : activeTheme.body;
  const currentTextColor = style?.color || activeTheme.ink;
  const currentHighlight = style?.highlightColor || (style?.highlight ? "#FFE681" : undefined);

  const effectiveListType = (e: (typeof bodyTargets)[number]): ListType => {
    if (e.style?.listType) return e.style.listType;
    if (activeLayoutId === "steps") return "number";
    return e.kind === "bullet" ? "bullet" : "none";
  };
  const allBulleted = bodyTargets.length > 0 && bodyTargets.every((e) => effectiveListType(e) === "bullet");
  const allNumbered = bodyTargets.length > 0 && bodyTargets.every((e) => effectiveListType(e) === "number");

  function setListType(next: "bullet" | "number") {
    if (!bodyTargets.length) return;
    const isAlready = next === "bullet" ? allBulleted : allNumbered;
    const targetType: ListType = isAlready ? "none" : next;
    change({
      elements: slide.elements.map((e) =>
        bodyTargets.includes(e) ? { ...e, style: { ...e.style, listType: targetType } } : e,
      ),
    });
  }

  function applyFontSize(pt: number) {
    const clamped = Math.min(72, Math.max(8, Math.round(pt)));
    format({ fontSize: clamped });
    setSizeInput(String(clamped));
  }

  function stepFontSize(delta: number) {
    const step = currentPt < 16 || (delta < 0 && currentPt <= 16) ? 1 : 2;
    applyFontSize(currentPt + delta * step);
  }

  const toggleMenu = (id: Exclude<FormatMenuId, null>) => {
    setOpenMenu(openMenu === id ? null : id);
  };

  const boldActive = targets.length > 0 && targets.every((e) => e.style?.bold ?? e.kind === "title");
  const italicActive = targets.length > 0 && targets.every((e) => !!e.style?.italic);
  const underlineActive = targets.length > 0 && targets.every((e) => !!e.style?.underline);
  const strikeActive = targets.length > 0 && targets.every((e) => !!e.style?.strikethrough);

  const themeSwatches = [
    { label: "Theme Ink", hex: activeTheme.ink },
    { label: "Theme Accent", hex: activeTheme.accent },
    { label: "Theme Muted", hex: activeTheme.muted },
  ];

  return (
    <div
      ref={barRef}
      className="tools format"
      role="group"
      aria-label="Slide design and text formatting"
      onClick={(e) => e.stopPropagation()}
    >
      {/* 1. Templates (18) visual gallery */}
      <div className="picker-anchor">
        <button
          type="button"
          className="picker-trigger"
          disabled={disabled}
          title="Choose slide design template"
          aria-expanded={openMenu === "themes"}
          aria-haspopup="listbox"
          onClick={() => toggleMenu("themes")}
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
          <AnchoredPopover className="theme-gallery" ariaLabel="Design templates">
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
          </AnchoredPopover>
        )}
      </div>

      {/* 2. Layouts (10) visual gallery */}
      <div className="picker-anchor">
        <button
          type="button"
          className="picker-trigger"
          disabled={disabled}
          title="Choose slide layout"
          aria-expanded={openMenu === "layouts"}
          aria-haspopup="listbox"
          onClick={() => toggleMenu("layouts")}
        >
          <LayoutTriggerIcon />
          <span>
            Layouts ({layoutEntries.length}): <strong>{layouts[activeLayoutId]}</strong>
          </span>
          <Icon name="chevron" size={14} />
        </button>
        {openMenu === "layouts" && (
          <AnchoredPopover className="layout-gallery" ariaLabel="Slide layouts">
            <div className="picker-head">
              <strong>Slide layouts ({layoutEntries.length})</strong>
              <span>Matches PowerPoint &amp; Google Slides</span>
            </div>
            <div className="layout-grid">
              {layoutEntries.map(([id, name]) => {
                const active = id === activeLayoutId;
                return (
                  <button
                    key={id}
                    type="button"
                    role="option"
                    aria-selected={active}
                    className={"theme-card" + (active ? " active" : "")}
                    onClick={() => {
                      change({ layout: id });
                      setOpenMenu(null);
                    }}
                  >
                    <LayoutMiniPreview id={id} spec={activeTheme} />
                    <span className="theme-card-name">
                      {name}
                      {active && <Icon name="check" size={14} />}
                    </span>
                  </button>
                );
              })}
            </div>
          </AnchoredPopover>
        )}
      </div>

      <i />

      <fieldset disabled={disabled || !targets.length}>
        {/* 3. Font family (15) */}
        <div className="picker-anchor">
          <button
            type="button"
            className="picker-trigger font-trigger"
            aria-label="Font family"
            title="Font family"
            aria-expanded={openMenu === "fonts"}
            aria-haspopup="listbox"
            disabled={disabled || !targets.length}
            style={{ fontFamily: currentFontStack }}
            onClick={() => toggleMenu("fonts")}
          >
            <span>{currentFontLabel}</span>
            <Icon name="chevron" size={14} />
          </button>
          {openMenu === "fonts" && (
            <AnchoredPopover className="font-gallery" ariaLabel="Font family">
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
            </AnchoredPopover>
          )}
        </div>

        {/* 4. Google Slides-style Font Size stepper + preset dropdown */}
        <div className="picker-anchor font-size-group" role="group" aria-label="Font size">
          <button
            type="button"
            className="size-step"
            aria-label="Decrease font size"
            title="Decrease font size"
            disabled={disabled || !targets.length || currentPt <= 8}
            onClick={() => stepFontSize(-1)}
          >
            −
          </button>
          <input
            type="text"
            inputMode="numeric"
            aria-label="Font size in points"
            title="Font size (pt)"
            className="size-input"
            value={sizeInput}
            onFocus={(e) => {
              e.currentTarget.select();
              setOpenMenu("font-size");
            }}
            onChange={(e) => setSizeInput(e.target.value.replace(/[^0-9]/g, ""))}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                const n = Number(sizeInput);
                if (Number.isFinite(n) && n >= 8) applyFontSize(n);
                else setSizeInput(String(currentPt));
                setOpenMenu(null);
                e.currentTarget.blur();
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                stepFontSize(1);
              } else if (e.key === "ArrowDown") {
                e.preventDefault();
                stepFontSize(-1);
              }
            }}
            onBlur={() => {
              const n = Number(sizeInput);
              if (Number.isFinite(n) && n >= 8 && n !== currentPt) applyFontSize(n);
              else setSizeInput(String(currentPt));
            }}
          />
          <button
            type="button"
            className="size-step"
            aria-label="Increase font size"
            title="Increase font size"
            disabled={disabled || !targets.length || currentPt >= 72}
            onClick={() => stepFontSize(1)}
          >
            +
          </button>
          {openMenu === "font-size" && (
            <AnchoredPopover className="size-gallery" ariaLabel="Font size presets">
              <div className="size-list">
                {FONT_SIZE_PRESETS.map((pt) => {
                  const active = currentPt === pt;
                  return (
                    <button
                      key={pt}
                      type="button"
                      role="option"
                      aria-selected={active}
                      className={"size-option" + (active ? " active" : "")}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        applyFontSize(pt);
                        setOpenMenu(null);
                      }}
                    >
                      <span>{pt} pt</span>
                      {active && <Icon name="check" size={13} />}
                    </button>
                  );
                })}
              </div>
            </AnchoredPopover>
          )}
        </div>

        <i />

        {/* 5. Bold, Italic, Underline, Strikethrough */}
        <button
          type="button"
          aria-label="Bold"
          title="Bold"
          aria-pressed={boldActive}
          onClick={() => format({ bold: !boldActive })}
        >
          <strong>B</strong>
        </button>
        <button
          type="button"
          aria-label="Italic"
          title="Italic"
          aria-pressed={italicActive}
          onClick={() => format({ italic: !italicActive })}
        >
          <em>I</em>
        </button>
        <button
          type="button"
          aria-label="Underline"
          title="Underline"
          aria-pressed={underlineActive}
          onClick={() => format({ underline: !underlineActive })}
        >
          <span style={{ textDecoration: "underline" }}>U</span>
        </button>
        <button
          type="button"
          aria-label="Strikethrough"
          title="Strikethrough"
          aria-pressed={strikeActive}
          onClick={() => format({ strikethrough: !strikeActive })}
        >
          <StrikethroughIcon />
        </button>

        {/* 6. Text color popover */}
        <div className="picker-anchor">
          <button
            type="button"
            aria-label="Text color"
            title="Text color"
            aria-expanded={openMenu === "text-color"}
            aria-haspopup="listbox"
            onClick={() => toggleMenu("text-color")}
          >
            <TextColorIcon color={currentTextColor} />
          </button>
          {openMenu === "text-color" && (
            <AnchoredPopover className="color-gallery" ariaLabel="Text color">
              <div className="picker-head">
                <strong>Text color</strong>
                <button
                  type="button"
                  className="color-reset"
                  onClick={() => {
                    format({ color: undefined });
                    setOpenMenu(null);
                  }}
                >
                  Default
                </button>
              </div>
              <div className="color-section-label">Theme</div>
              <div className="color-grid">
                {themeSwatches.map((sw) => {
                  const active = style?.color?.toUpperCase() === sw.hex.toUpperCase();
                  return (
                    <button
                      key={sw.label}
                      type="button"
                      className={"color-swatch" + (active ? " active" : "")}
                      title={sw.label}
                      aria-label={sw.label}
                      aria-selected={active}
                      style={{ background: sw.hex }}
                      onClick={() => {
                        format({ color: sw.hex });
                        setOpenMenu(null);
                      }}
                    />
                  );
                })}
              </div>
              <div className="color-section-label">Classroom palette</div>
              <div className="color-grid">
                {TEXT_COLOR_SWATCHES.map((sw) => {
                  const active = style?.color?.toUpperCase() === sw.hex.toUpperCase();
                  return (
                    <button
                      key={sw.hex}
                      type="button"
                      className={"color-swatch" + (active ? " active" : "")}
                      title={sw.label}
                      aria-label={sw.label}
                      aria-selected={active}
                      style={{ background: sw.hex }}
                      onClick={() => {
                        format({ color: sw.hex });
                        setOpenMenu(null);
                      }}
                    />
                  );
                })}
              </div>
            </AnchoredPopover>
          )}
        </div>

        {/* 7. Highlight color popover */}
        <div className="picker-anchor">
          <button
            type="button"
            aria-label="Highlight color"
            title="Highlight color"
            aria-expanded={openMenu === "highlight-color"}
            aria-haspopup="listbox"
            onClick={() => toggleMenu("highlight-color")}
          >
            <HighlightIcon color={currentHighlight} />
          </button>
          {openMenu === "highlight-color" && (
            <AnchoredPopover className="color-gallery" ariaLabel="Highlight color">
              <div className="picker-head">
                <strong>Highlight</strong>
                <button
                  type="button"
                  className="color-reset"
                  onClick={() => {
                    format({ highlight: false, highlightColor: undefined });
                    setOpenMenu(null);
                  }}
                >
                  None
                </button>
              </div>
              <div className="color-grid highlight-grid">
                {HIGHLIGHT_SWATCHES.map((sw) => {
                  const active = currentHighlight?.toUpperCase() === sw.hex.toUpperCase();
                  return (
                    <button
                      key={sw.hex}
                      type="button"
                      className={"color-swatch" + (active ? " active" : "")}
                      title={sw.label}
                      aria-label={sw.label + " highlight"}
                      aria-selected={active}
                      style={{ background: sw.hex }}
                      onClick={() => {
                        format({ highlight: true, highlightColor: sw.hex });
                        setOpenMenu(null);
                      }}
                    />
                  );
                })}
              </div>
            </AnchoredPopover>
          )}
        </div>

        <i />

        {/* 8. Alignment */}
        {(["left", "center", "right"] as const).map((align) => {
          const active = targets.length > 0 && targets.every((e) => e.style?.align === align);
          const label = "Align " + align;
          return (
            <button
              key={align}
              type="button"
              aria-label={label}
              title={label}
              aria-pressed={active}
              onClick={() => format({ align: active ? undefined : align })}
            >
              <AlignIcon align={align} />
            </button>
          );
        })}

        <i />

        {/* 9. Bulleted & Numbered lists */}
        <button
          type="button"
          aria-label="Bulleted list"
          title="Bulleted list"
          disabled={!bodyTargets.length}
          aria-pressed={allBulleted}
          onClick={() => setListType("bullet")}
        >
          <BulletListIcon />
        </button>
        <button
          type="button"
          aria-label="Numbered list"
          title="Numbered list"
          disabled={!bodyTargets.length}
          aria-pressed={allNumbered}
          onClick={() => setListType("number")}
        >
          <NumberListIcon />
        </button>

        <i />

        {/* 10. Callout box + Add element */}
        <button
          type="button"
          aria-label="Callout box"
          title="Wrap in a highlighted takeaway box"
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
          <CalloutIcon />
          Callout
        </button>

        {onAddElement && (
          <div className="picker-anchor">
            <button
              type="button"
              className="picker-trigger"
              aria-label="Add element"
              title="Add bullet point, text note, or callout box"
              aria-expanded={openMenu === "add-element"}
              aria-haspopup="menu"
              onClick={() => toggleMenu("add-element")}
            >
              <Icon name="plus" size={14} />
              <span>Add element</span>
              <Icon name="chevron" size={13} />
            </button>
            {openMenu === "add-element" && (
              <AnchoredPopover className="element-menu" role="menu" ariaLabel="Add element">
                <button
                  type="button"
                  role="menuitem"
                  className="font-option"
                  onClick={() => {
                    onAddElement("bullet");
                    setOpenMenu(null);
                  }}
                >
                  Bullet point
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="font-option"
                  onClick={() => {
                    onAddElement("body");
                    setOpenMenu(null);
                  }}
                >
                  Text note
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="font-option"
                  onClick={() => {
                    onAddElement("body", true);
                    setOpenMenu(null);
                  }}
                >
                  Callout box
                </button>
              </AnchoredPopover>
            )}
          </div>
        )}
      </fieldset>

      <small className="format-scope">
        {!targets.length
          ? "Select text"
          : selection.kind === "elements" || selection.kind === "text"
            ? "Selected text"
            : "Slide text"}
      </small>
    </div>
  );
}
