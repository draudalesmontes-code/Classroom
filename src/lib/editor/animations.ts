import type { SlideElement } from "./types";

const edges = ["left", "right", "top", "bottom"] as const;

export const SUPPORTED_EFFECTS = {
  none: { label: "None", directions: [] },
  appear: { label: "Appear", directions: [] },
  "fade-in": { label: "Fade in", directions: [] },
  "fade-out": { label: "Fade out", directions: [] },
  "fly-in-left": { label: "Fly in from left", directions: [] },
  "fly-in-right": { label: "Fly in from right", directions: [] },
  "fly-in-bottom": { label: "Fly in from bottom", directions: [] },
  "fly-in-top": { label: "Fly in from top", directions: [] },
  "zoom-in": { label: "Zoom in", directions: [] },
  "zoom-out": { label: "Zoom out", directions: [] },
  // Legacy / extra Google Slides effects kept for backward compatibility
  fade: { label: "Fade", directions: [] },
  fly_in: { label: "Fly in", directions: edges },
  zoom: { label: "Zoom", directions: [] },
  wipe: { label: "Wipe", directions: edges },
  spin: { label: "Spin", directions: ["clockwise", "counterclockwise"] },
} as const;

export const ANIMATION_PICKER_EFFECTS: readonly Effect[] = [
  "none",
  "appear",
  "fade-in",
  "fade-out",
  "fly-in-left",
  "fly-in-right",
  "fly-in-bottom",
  "fly-in-top",
  "zoom-in",
  "zoom-out",
  "wipe",
  "spin",
];

export const START = {
  on_click: "On click",
  with_previous: "With previous",
  after_previous: "After previous",
} as const;

export const SPEEDS = { fast: 300, medium: 600, slow: 1100 } as const;
export const SPEED_LABELS: Record<keyof typeof SPEEDS, string> = {
  fast: "Fast (0.3s)",
  medium: "Medium (0.6s)",
  slow: "Slow (1.1s)",
};

export type Effect = keyof typeof SUPPORTED_EFFECTS;
export type AnimationStep = {
  elementId: string;
  effect: Effect;
  start: keyof typeof START;
  direction: string | null;
  durationMs: number;
};

export function isExitEffect(effect: Effect): boolean {
  return effect === "fade-out" || effect === "zoom-out";
}

export function normalizeEffect(name: string) {
  const raw = name.trim().toLowerCase();
  const dashed = raw.replace(/[_\s]+/g, "-");
  if (Object.hasOwn(SUPPORTED_EFFECTS, dashed)) return { effect: dashed as Effect, message: "" };
  const key = raw.replace(/[-\s]+/g, "_");
  if (Object.hasOwn(SUPPORTED_EFFECTS, key)) return { effect: key as Effect, message: "" };
  if (/^fly[_-]in[_-]from[_-](left|right|top|bottom)$/.test(dashed)) {
    const dir = dashed.split("-").at(-1)! as "left" | "right" | "top" | "bottom";
    return { effect: (`fly-in-${dir}`) as Effect, message: "" };
  }
  const effect: Effect = /bounce|pulse|pop|grow/.test(key)
    ? "zoom"
    : /slide|float|move/.test(key)
      ? "fly_in"
      : /rotate|twirl/.test(key)
        ? "spin"
        : "fade";
  return {
    effect,
    message:
      'Google Slides has no "' +
      name +
      '" effect, so Homeroom used "' +
      SUPPORTED_EFFECTS[effect].label +
      '" instead.',
  };
}

const unsupportedEffects =
  /\b(bounce|pulse|pop|grow|slide in|float|move|rotate|twirl|dissolve|flip|swirl|flash|shake|explode|disappear)\b/i;

export function effectNotice(prompt: string) {
  const name = prompt.match(unsupportedEffects)?.[0];
  return name ? normalizeEffect(name[0].toUpperCase() + name.slice(1)).message : "";
}

export function parseAnimationRequest(text: string, elements: SlideElement[]): AnimationStep[] {
  const request = text.toLowerCase();
  const clauses = request
    .split(/ after (?:the )?(?=title|bullets?|image|body)/)
    .reverse()
    .flatMap((c) => c.split(/(?: and )?then /));
  const steps: AnimationStep[] = [];
  for (const clause of clauses) {
    const kinds = clause.match(/title|bullet|image|body/g);
    const verb =
      clause.match(unsupportedEffects)?.[0] ??
      clause.match(/fade out|zoom out|fly|flies|fade|appear|zoom|wipe|spin|slide/)?.[0];
    const { effect } = normalizeEffect(
      verb === "fly" || verb === "flies"
        ? "fly_in"
        : verb === "fade out"
          ? "fade-out"
          : verb === "zoom out"
            ? "zoom-out"
            : (verb ?? "fade"),
    );
    const direction =
      SUPPORTED_EFFECTS[effect].directions.find((d) => new RegExp("\\b" + d + "\\b").test(clause)) ?? null;
    const durationMs = /fast|quick/.test(clause) ? SPEEDS.fast : /slow/.test(clause) ? SPEEDS.slow : SPEEDS.medium;
    for (const e of elements) {
      if (kinds && !kinds.includes(e.kind)) continue;
      const start = /together|with previous/.test(clause)
        ? "with_previous"
        : /automatic|after previous|one after/.test(clause) ||
            (steps.length && clauses.length > 1 && !/click/.test(clause))
          ? "after_previous"
          : "on_click";
      steps.push({ elementId: e.id, effect, direction, durationMs, start });
    }
  }
  return steps;
}

// Group zero plays on entry. Each subsequent group waits for a click.
export function playback(steps: AnimationStep[], auto = false) {
  let group = 0,
    delay = 0,
    end = 0;
  return steps
    .filter((step) => step.effect !== "none")
    .map((step) => {
      if (step.start === "on_click") {
        if (auto) delay = end + 250;
        else {
          group++;
          delay = 0;
          end = 0;
        }
      } else if (step.start === "after_previous") delay = end;
      end = Math.max(end, delay + step.durationMs);
      return { ...step, group, delay };
    });
}
