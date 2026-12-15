import type { SlideElement } from "./types";

const edges = ["left", "right", "top", "bottom"] as const;
export const SUPPORTED_EFFECTS = {
  appear: { label: "Appear", directions: [] },
  fade: { label: "Fade", directions: [] },
  fly_in: { label: "Fly in", directions: edges },
  zoom: { label: "Zoom", directions: [] },
  wipe: { label: "Wipe", directions: edges },
  spin: { label: "Spin", directions: ["clockwise", "counterclockwise"] },
} as const;
export const START = {
  on_click: "On click",
  with_previous: "With previous",
  after_previous: "After previous",
};
export const SPEEDS = { fast: 350, medium: 650, slow: 1100 };
export type Effect = keyof typeof SUPPORTED_EFFECTS;
export type AnimationStep = {
  elementId: string;
  effect: Effect;
  start: keyof typeof START;
  direction: string | null;
  durationMs: number;
};

export function normalizeEffect(name: string) {
  const key = name
    .trim()
    .toLowerCase()
    .replace(/[- ]/g, "_")
    .replace(/^(fade|zoom)_in$/, "$1");
  if (Object.hasOwn(SUPPORTED_EFFECTS, key)) return { effect: key as Effect, message: "" };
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
  /\b(bounce|pulse|pop|grow|slide in|float|move|rotate|twirl|dissolve|flip|swirl|flash|shake|explode|disappear|fade out)\b/i;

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
      clause.match(unsupportedEffects)?.[0] ?? clause.match(/fly|flies|fade|appear|zoom|wipe|spin|slide/)?.[0];
    const { effect } = normalizeEffect(verb === "fly" || verb === "flies" ? "fly_in" : (verb ?? "fade"));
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
  return steps.map((step) => {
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
