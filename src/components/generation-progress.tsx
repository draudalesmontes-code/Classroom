"use client";

import { useEffect, useState } from "react";

type Props = { label: string; estimateSeconds: number; overtimeLabel?: string };

export function GenerationProgress({ label, estimateSeconds, overtimeLabel = "Almost done—wrapping up…" }: Props) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const start = Date.now();
    const id = setInterval(() => setElapsed((Date.now() - start) / 1000), 250);
    return () => clearInterval(id);
  }, []);
  const estimate = Math.max(1, estimateSeconds);
  const percent = Math.min(92, 92 * (1 - Math.exp((-2.2 * elapsed) / estimate)));
  const over = elapsed > estimate;
  return (
    <div className="gen-progress" role="status" aria-live="polite">
      <div className="gen-progress-head">
        <span className="gen-progress-label">{over ? overtimeLabel : label}</span>
        <span className="gen-progress-time">
          {Math.floor(elapsed)}s elapsed{over ? "" : " · About " + Math.round(estimate) + "s"}
        </span>
      </div>
      <div className="gen-progress-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percent)}>
        <div className="gen-progress-fill" style={{ width: percent + "%" }} />
      </div>
    </div>
  );
}
