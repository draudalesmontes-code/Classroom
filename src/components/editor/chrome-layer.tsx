"use client";

import { SLIDE_H, SLIDE_W, type ChromeShape } from "@/lib/editor/themes";

function dashArray(dash?: "solid" | "dash" | "dot"): string | undefined {
  if (dash === "dash") return "0.14 0.08";
  if (dash === "dot") return "0.03 0.06";
  return undefined;
}

/**
 * Renders shared 16:9 template ChromeShape vectors as crisp SVG.
 * Used identically in Slide, ThemeMiniPreview, and DeckCover.
 */
export function ChromeLayer({
  shapes,
  className = "chrome-svg",
}: {
  shapes: ChromeShape[];
  className?: string;
}) {
  return (
    <svg
      className={className}
      viewBox={`0 0 ${SLIDE_W} ${SLIDE_H}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {shapes.map((s, i) => {
        // 1pt = 1/72 inch, and viewBox coordinates are in inches (13.333 x 7.5)
        const strokeWidth = ((s.linePt ?? 1) / 72) * 1.15;
        const strokeDasharray = dashArray(s.dash);
        const opacity = s.opacity;

        if (s.shape === "line") {
          return (
            <line
              key={i}
              x1={s.x}
              y1={s.y}
              x2={s.x + s.w}
              y2={s.y + s.h}
              stroke={s.line}
              strokeWidth={strokeWidth}
              strokeDasharray={strokeDasharray}
              opacity={opacity}
            />
          );
        }

        if (s.shape === "ellipse") {
          return (
            <ellipse
              key={i}
              cx={s.x + s.w / 2}
              cy={s.y + s.h / 2}
              rx={s.w / 2}
              ry={s.h / 2}
              fill={s.fill ?? "none"}
              stroke={s.line}
              strokeWidth={s.line ? strokeWidth : undefined}
              strokeDasharray={strokeDasharray}
              opacity={opacity}
            />
          );
        }

        const r = s.shape === "roundRect" ? (s.radius ?? 0.14) : undefined;
        return (
          <rect
            key={i}
            x={s.x}
            y={s.y}
            width={s.w}
            height={s.h}
            rx={r}
            ry={r}
            fill={s.fill ?? "none"}
            stroke={s.line}
            strokeWidth={s.line ? strokeWidth : undefined}
            strokeDasharray={strokeDasharray}
            opacity={opacity}
          />
        );
      })}
    </svg>
  );
}
