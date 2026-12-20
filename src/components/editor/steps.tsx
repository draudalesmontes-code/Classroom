import {
  ANIMATION_PICKER_EFFECTS,
  SPEED_LABELS,
  SPEEDS,
  START,
  SUPPORTED_EFFECTS,
  type AnimationStep,
  type Effect,
} from "@/lib/editor/animations";
import type { Target } from "@/lib/editor/targets";
import { Icon } from "../icon";

export function Steps({
  target,
  steps,
  update,
  preview,
}: {
  target: Target;
  steps: AnimationStep[];
  update: (next: AnimationStep[]) => void;
  preview?: () => void;
}) {
  return (
    <div className="steps">
      <strong>Slide {target.position + 1}</strong>
      {steps.map((step, i) => {
        const meta = SUPPORTED_EFFECTS[step.effect] ?? SUPPORTED_EFFECTS["fade-in"];
        const directions = meta.directions;
        const effectOptions: readonly Effect[] = ANIMATION_PICKER_EFFECTS.includes(step.effect)
          ? ANIMATION_PICKER_EFFECTS
          : [step.effect, ...ANIMATION_PICKER_EFFECTS];
        function patch(change: Partial<AnimationStep>) {
          update(steps.map((s, j) => (i === j ? { ...s, ...change } : s)));
        }
        return (
          <div className="step" key={i}>
            <strong>{i + 1}</strong>
            <select
              aria-label="Element"
              value={step.elementId}
              onChange={(ev) => patch({ elementId: ev.target.value })}
            >
              {target.elements.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.kind === "bullet" ? "Bullet " + e.position : e.kind}
                </option>
              ))}
            </select>
            <select
              aria-label="Effect"
              value={step.effect}
              onChange={(ev) => {
                const effect = ev.target.value as Effect;
                patch({ effect, direction: SUPPORTED_EFFECTS[effect].directions[0] ?? null });
              }}
            >
              {effectOptions.map((k) => (
                <option key={k} value={k}>
                  {SUPPORTED_EFFECTS[k].label}
                </option>
              ))}
            </select>
            <button type="button" aria-label="Remove step" onClick={() => update(steps.filter((_, j) => i !== j))}>
              <Icon name="x" size={15} />
            </button>
            <select
              aria-label="Start"
              value={step.start}
              onChange={(ev) => patch({ start: ev.target.value as AnimationStep["start"] })}
            >
              {Object.entries(START).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <select
              aria-label="Speed"
              value={step.durationMs}
              onChange={(ev) => patch({ durationMs: Number(ev.target.value) })}
            >
              {(Object.keys(SPEEDS) as (keyof typeof SPEEDS)[]).map((k) => (
                <option key={k} value={SPEEDS[k]}>
                  {SPEED_LABELS[k]}
                </option>
              ))}
              {!Object.values<number>(SPEEDS).includes(step.durationMs) && (
                <option value={step.durationMs}>{step.durationMs} ms</option>
              )}
            </select>
            {!!directions.length && (
              <select
                aria-label="Direction"
                value={step.direction || directions[0]}
                onChange={(ev) => patch({ direction: ev.target.value })}
              >
                {directions.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            )}
          </div>
        );
      })}
      <button
        type="button"
        onClick={() =>
          update([
            ...steps,
            {
              elementId: target.elements[0].id,
              effect: "fade-in",
              durationMs: SPEEDS.medium,
              start: "on_click",
              direction: null,
            },
          ])
        }
      >
        <Icon name="plus" size={15} />
        Add step
      </button>
      {preview && (
        <button type="button" disabled={!steps.length} onClick={preview}>
          <Icon name="play" size={15} />
          Preview
        </button>
      )}
    </div>
  );
}
