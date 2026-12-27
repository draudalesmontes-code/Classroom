"use client";

import { ChromeLayer } from "@/components/editor/chrome-layer";
import { chromeShapes, resolveTheme } from "@/lib/editor/themes";
import type { DeckThemeId } from "@/lib/editor/types";

export function DeckCover({
  theme,
  title,
  subtitle,
  badge,
}: {
  theme?: DeckThemeId;
  title: string;
  subtitle?: string;
  badge?: string;
}) {
  const spec = resolveTheme(theme);
  const shapes = chromeShapes(spec, "title-bullets");

  return (
    <div
      className="deck-cover"
      style={{
        background: spec.background,
        color: spec.ink,
        borderColor: spec.border,
      }}
      aria-hidden="true"
    >
      <span className="deck-cover-chrome">
        <ChromeLayer shapes={shapes} />
      </span>
      <div className="deck-cover-inner">
        <div
          className="deck-cover-accent-pill"
          style={{ background: spec.accentSoft, color: spec.accent }}
        >
          {spec.name}
        </div>
        <div
          className="deck-cover-title"
          style={{ fontFamily: spec.heading, color: spec.ink }}
        >
          {title || "Untitled deck"}
        </div>
        {subtitle ? (
          <div
            className="deck-cover-sub"
            style={{ fontFamily: spec.body, color: spec.muted }}
          >
            {subtitle}
          </div>
        ) : (
          <div className="deck-cover-lines">
            <span style={{ background: spec.border }} />
            <span style={{ background: spec.border, width: "68%" }} />
          </div>
        )}
      </div>
      {badge ? (
        <span
          className="deck-cover-badge"
          style={{ background: spec.accent, color: spec.onAccent }}
        >
          {badge}
        </span>
      ) : null}
    </div>
  );
}
