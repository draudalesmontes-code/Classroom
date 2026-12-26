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
