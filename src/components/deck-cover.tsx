"use client";

import { resolveTheme } from "@/lib/editor/themes";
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
      {spec.chrome === "top-band" && (
        <span className="deck-cover-band" style={{ background: spec.accent }} />
      )}
      {spec.chrome === "left-rail" && (
        <span className="deck-cover-rail" style={{ background: spec.accent }} />
      )}
      {spec.chrome === "bottom-bar" && (
        <span className="deck-cover-bottom" style={{ background: spec.accent }} />
      )}
      {spec.chrome === "corner-tab" && (
        <span className="deck-cover-tab" style={{ background: spec.accent }} />
      )}
      {spec.chrome === "split-header" && (
        <span
          className="deck-cover-split"
          style={{ background: spec.surface, borderBottomColor: spec.border }}
        />
      )}
      <div
        className={
          spec.chrome === "framed-card"
            ? "deck-cover-inner framed"
            : spec.chrome === "left-rail"
              ? "deck-cover-inner rail-pad"
              : "deck-cover-inner"
        }
        style={
          spec.chrome === "framed-card"
            ? { background: spec.surface, borderColor: spec.border }
            : undefined
        }
      >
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
