import type { StageView } from "@/lib/home";

export function GenerationStages({ stages }: { stages: StageView[] }) {
  const active = stages.find((stage) => stage.state === "active");
  return (
    <div className="stage-wrap">
      <ol className="stages" aria-label="Generation progress">
        {stages.map((stage) => (
          <li key={stage.id} className={`stage ${stage.state}`} aria-current={stage.state === "active" ? "step" : undefined}>
            <span className="stage-name">{stage.label}</span>
            <span className="fine">
              {stage.state === "done" ? "Done" : stage.state === "error" ? "Needs attention" : stage.estimate}
            </span>
          </li>
        ))}
      </ol>
      {active ? (
        <p className="fine stage-note">
          {active.label} is underway. {active.estimate}.
        </p>
      ) : null}
    </div>
  );
}
