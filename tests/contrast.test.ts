import { themes, textStyle } from "../src/lib/editor/themes";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const PAIRS = [
  ...["sn-soft", "sn-accentsoft", "sn-surface", "sn-bg"].flatMap((bg) =>
    ["sn-muted", "sn-ink", "sn-accentink"].map((ink) => [ink, bg]),
  ),
  ["sn-primaryink", "sn-primarydeep"],
  ["sn-accentink", "sn-input"],
  ["sn-ink", "sn-input"],
  ["sn-muted", "sn-input"],
  ["sn-ink", "sn-bg"],
  ["sn-ink", "sn-surface"],
  ["sn-muted", "sn-bg"],
  ["sn-muted", "sn-surface"],
  ["sn-primaryink", "sn-primary"],
  ["sn-sideink", "sn-side"],
  ["sn-sidemuted", "sn-side"],
  ["sn-segonink", "sn-segon"],
  ["sn-accentink", "sn-accentsoft"],
  ["sn-stepink", "sn-step1"],
  ["sn-stepink", "sn-step2"],
  ["sn-stepink", "sn-step3"],
  ["sn-sideink", "sn-sideactive"],
  ["sn-bgink", "sn-bg"],
];

test("garden text tokens meet 4.5:1", async () => {
  const theme = await readFile(new URL("../src/app/theme.css", import.meta.url), "utf8");
  const ui = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");
  const home = await readFile(new URL("../src/components/home-screen.tsx", import.meta.url), "utf8");
  const box = await readFile(new URL("../src/components/build-box.tsx", import.meta.url), "utf8");
  const editor = await readFile(
    new URL("../src/app/plans/[planId]/days/[day]/editor.css", import.meta.url),
    "utf8",
  );
  const used = `${editor}\n${ui}\n${home}\n${box}`;
  for (const [ink, surface] of PAIRS) {
    assert.equal(
      used.includes(`--${ink}`) || used.includes(`--${surface}`),
      true,
      `${ink} on ${surface} is not used`,
    );
    const ratio = contrast(token(theme, ink), token(theme, surface));
    assert.equal(ratio >= 4.5, true, `${ink} on ${surface} is ${ratio.toFixed(2)}`);
  }
});

function token(css: string, name: string): string {
  const match = css.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`));
  assert.ok(match, name);
  return match[1]!.toLowerCase();
}

function contrast(ink: string, surface: string): number {
  const hi = Math.max(luminance(ink), luminance(surface));
  const lo = Math.min(luminance(ink), luminance(surface));
  return (hi + 0.05) / (lo + 0.05);
}

function luminance(hex: string): number {
  const value = parseInt(hex.slice(1), 16);
  const channel = (shift: number) => {
    const raw = ((value >> shift) & 255) / 255;
    return raw <= 0.04045 ? raw / 12.92 : ((raw + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(16) + 0.7152 * channel(8) + 0.0722 * channel(0);
}

test("all twenty-six slide themes and text highlights meet AA contrast", () => {
  assert.equal(Object.keys(themes).length, 26);
  for (const t of Object.values(themes)) {
    for (const [fg, bg, label] of [
      [t.ink, t.background, "ink/background"],
      [t.ink, t.surface, "ink/surface"],
      [t.ink, t.accentSoft, "ink/accentSoft"],
      [t.muted, t.background, "muted/background"],
      [t.muted, t.surface, "muted/surface"],
      [t.accent, t.background, "accent/background"],
      [t.accent, t.surface, "accent/surface"],
      [t.accent, t.accentSoft, "accent/accentSoft"],
      [t.onAccent, t.accent, "onAccent/accent"],
    ] as const) {
      assert.ok(contrast(fg, bg) >= 4.5, `${t.name} ${label} (${fg} on ${bg}) = ${contrast(fg, bg).toFixed(2)}`);
    }
  }
  const highlight = textStyle({highlight: true});
  assert.ok(contrast(String(highlight.color), String(highlight.background)) >= 4.5);
});
