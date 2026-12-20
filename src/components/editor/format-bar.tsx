import {
  fonts,
  formatElements,
  formatTargets,
  layouts,
  themes,
  type DeckThemeId,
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
  const targets = formatTargets(slide, selection);
  const style = targets[0]?.style;
  const size = style?.fontSize ?? 100;
  const format = (patch: TextStyle) => change({ elements: formatElements(slide, selection, patch) });
  const bodyTargets = targets.filter((e) => e.kind === "body" || e.kind === "bullet");
  const allCallout = bodyTargets.length > 0 && bodyTargets.every((e) => !!e.style?.callout);

  return (
    <div className="tools format" role="group" aria-label="Slide design and text formatting">
      <label>
        Theme{" "}
        <select
          disabled={disabled}
          value={deck.theme ?? "garden"}
          onChange={(e) => setTheme(e.target.value as DeckThemeId)}
        >
          {Object.entries(themes).map(([id, t]) => (
            <option key={id} value={id}>
              {t.name}
            </option>
          ))}
        </select>
      </label>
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
        <select
          aria-label="Font family"
          value={style?.fontFamily ?? ""}
          onChange={(e) => format({ fontFamily: (e.target.value || undefined) as FontFamilyId | undefined })}
        >
          <option value="">Theme font</option>
          {Object.entries(fonts).map(([id, [, name]]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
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
