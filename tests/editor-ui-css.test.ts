import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../src/app/plans/[planId]/days/[day]/editor.css", import.meta.url), "utf8");
const drawer = readFileSync(new URL("../src/components/editor/revision-drawer.tsx", import.meta.url), "utf8");
const formatBar = readFileSync(new URL("../src/components/editor/format-bar.tsx", import.meta.url), "utf8");

function rule(selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = css.match(new RegExp("(^|\\n)" + escaped + "\\s*\\{([^}]*)\\}"));
  assert.ok(match, "missing CSS rule for " + selector);
  return match![2];
}

test("editor popovers are anchored floating panels, not inline flow", () => {
  const popover = rule(".editor .picker-popover");
  assert.match(popover, /position:\s*absolute/);
  assert.match(popover, /z-index:\s*\d+/);
  assert.match(popover, /background:\s*var\(--sn-surface\)/);
  assert.match(rule(".editor .picker-anchor"), /position:\s*relative/);
});

test("template, layout, and font galleries keep their grid and scroll styling", () => {
  const gallery = rule(".editor .theme-gallery");
  assert.match(gallery, /overflow-y:\s*auto/);
  assert.match(rule(".editor .theme-grid"), /display:\s*grid/);
  assert.match(rule(".editor .layout-grid"), /display:\s*grid/);
  assert.match(rule(".editor .font-gallery"), /overflow-y:\s*auto/);
  assert.match(rule(".editor .theme-card"), /border:/);
  for (const cls of ["theme-gallery", "layout-gallery", "font-gallery", "color-gallery", "size-gallery", "element-menu"]) {
    assert.ok(formatBar.includes(cls), "format bar renders " + cls);
  }
});

test("slide rail lock buttons overlay the thumbnail and bulk bar is styled", () => {
  assert.match(rule(".editor .thumb-card"), /position:\s*relative/);
  assert.match(rule(".editor .thumb-card .thumb-lock"), /position:\s*absolute/);
  assert.match(rule(".editor .rail-bulk"), /display:\s*flex/);
});

test("context and files drawer keeps its layout rules", () => {
  assert.match(rule(".editor .context-drawer .drawer-head"), /display:\s*flex/);
  assert.match(rule(".editor .context-drawer .file-drop"), /border:/);
});

test("deck title keeps a minimum width and the header wraps instead of overflowing", () => {
  assert.match(css, /\.editor header \{[^}]*flex-wrap:\s*wrap/);
  assert.match(rule(".editor header .heading"), /min-width:/);
  const info = rule(".editor header .context-info");
  assert.match(info, /width:\s*auto/);
  assert.match(info, /padding:\s*0/);
});

test("version history drawer is positioned with app CSS, not unshipped utility classes", () => {
  assert.match(drawer, /className="revision-backdrop"/);
  assert.match(drawer, /className="revision-drawer"/);
  assert.doesNotMatch(drawer, /fixed inset-0|bg-black\/25|max-w-md/);
  const backdrop = rule(".revision-backdrop");
  assert.match(backdrop, /position:\s*fixed/);
  assert.match(backdrop, /inset:\s*0/);
  assert.match(rule(".revision-drawer"), /overflow-y:\s*auto/);
});

test("Context & files stays visible on narrower laptops (<=1050px)", () => {
  const start = css.indexOf("@media (max-width: 1050px)");
  assert.ok(start >= 0, "missing 1050px media query");
  const block = css.slice(start, css.indexOf("@media", start + 10));
  assert.doesNotMatch(block, /\.editor \.context\s*,/);
  assert.doesNotMatch(block, /\.editor \.context\s*\{[^}]*display:\s*none/);
});

test("multi-select bulk bar stays inside the narrow slide rail", () => {
  const blocks = [...css.matchAll(/\.editor \.rail-bulk \{([^}]*)\}/g)].map((m) => m[1]).join("\n");
  assert.match(blocks, /max-width:\s*100%/);
  assert.match(blocks, /box-sizing:\s*border-box/);
  const chips = [...css.matchAll(/\.editor \.rail-bulk \.chip \{([^}]*)\}/g)].map((m) => m[1]).join("\n");
  assert.match(chips, /min-width:\s*0/);
});

test("skip link is fully hidden until focused, and search shows one clear button", () => {
  const globals = readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf8");
  const skip = globals.match(/\n\.skip \{([^}]*)\}/);
  assert.ok(skip);
  const top = Number(skip![1].match(/top:\s*(-?\d+)px/)![1]);
  assert.ok(top <= -60, "skip link top should clear its own height, got " + top);
  assert.match(globals, /\.dash-search input\[type="search"\]::-webkit-search-cancel-button/);
});

test("slide rail selection count does not break mid-phrase", () => {
  assert.match(rule(".editor .rail > .row > strong"), /white-space:\s*nowrap/);
});

const slideSrc = readFileSync(new URL("../src/components/editor/slide.tsx", import.meta.url), "utf8");
const deckEditorSrc = readFileSync(new URL("../src/app/plans/[planId]/days/[day]/deck-editor.tsx", import.meta.url), "utf8");

test("text boxes get a multi-select tick box only when the slide is editable", () => {
  assert.match(slideSrc, /\{c && !image && \(\s*<input\s+type="checkbox"\s+className="element-check"/);
  assert.match(slideSrc, /aria-label=\{"Select " \+ label\}/);
  assert.match(slideSrc, /checked=\{ticked\}/);
  // Ticking toggles the id in the elements selection and returns to none when the last box is unticked.
  assert.match(slideSrc, /function toggleTick\(\)/);
  assert.match(slideSrc, /next\.length \? \{ kind: "elements", slideId: slide\.id, elementIds: next \} : \{ kind: "none" \}/);
  // Clicks on the tick box do not bubble to the sheet (which clears selection) or start text editing.
  const check = slideSrc.slice(slideSrc.indexOf('className="element-check"'), slideSrc.indexOf("onChange={() => {}}", slideSrc.indexOf('className="element-check"')));
  assert.match(check, /onPointerDown=\{\(ev\) => ev\.stopPropagation\(\)\}/);
  assert.match(check, /onMouseDown=\{\(ev\) => \{\s*ev\.stopPropagation\(\);/);
  assert.match(check, /onClick=\{\(ev\) => \{\s*ev\.stopPropagation\(\);\s*toggleTick\(\);/);
  // Shift-click multi-select is unchanged.
  assert.match(slideSrc, /shift && !image && !slide\.elements\.some/);
  assert.match(slideSrc, /select\(ev\.shiftKey\)/);
  // The sheet marks an active elements selection so every tick box stays visible.
  assert.match(slideSrc, /" multi-selecting"/);
});

test("selection chip reports the number of selected boxes and clears the selection", () => {
  assert.match(deckEditorSrc, /\{count\} \{count === 1 \? "box" : "boxes"\} selected/);
  assert.match(deckEditorSrc, /className="selection-chip-clear" onClick=\{\(\) => select\(none\)\}/);
  assert.match(deckEditorSrc, /selection\.kind === "elements" &&\s*selection\.slideId === slide\.id/);
  // The chip lives above the canvas, so it never covers slide text or the floating Regenerate button.
  assert.doesNotMatch(slideSrc, /selection-chip/);
  assert.match(rule(".editor .mini .selection-chip"), /margin-left:\s*auto/);
});

test("tick boxes show on hover, during multi-select, and on touch, and stay out of print", () => {
  const base = rule(".editor .sheet.editable .element-check");
  assert.match(base, /position:\s*absolute/);
  assert.match(base, /opacity:\s*0/);
  assert.match(base, /left:\s*-\d+px/);
  assert.match(css, /\.editor \.sheet\.editable:hover \.element-check/);
  assert.match(css, /\.editor \.sheet\.editable\.multi-selecting \.element-check/);
  assert.match(css, /@media \(hover: none\), \(pointer: coarse\) \{\s*\.editor \.sheet\.editable \.element-check \{\s*opacity:\s*1/);
  const printBlocks = css.split("@media print").slice(1).join("\n");
  assert.match(printBlocks, /\.editor \.element-check,\s*\.editor \.selection-chip \{\s*display:\s*none !important/);
  assert.match(rule(".editor .mini .selection-chip"), /background:\s*var\(--sn-accentsoft\)/);
  assert.match(rule(".editor .mini .selection-chip"), /color:\s*var\(--sn-accentink\)/);
});
