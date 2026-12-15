"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { generateDay } from "@/app/actions";

export function ContinueDecks({ planId, missing, dayCount }: { planId: string; missing: number[]; dayCount: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (missing.length === 0) return null;
  return (
    <div className="actions">
      <button
        className="button"
        type="button"
        disabled={Boolean(busy)}
        onClick={async () => {
          setError(null);
          for (const day of missing) {
            setBusy(`Writing day ${day} of ${dayCount}…`);
            let retry = true;
            let done = false;
            for (let attempt = 0; attempt < 20 && !done; attempt += 1) {
              const result = await generateDay(planId, day, retry);
              retry = false;
              if (!result.ok) {
                setError(result.error);
                setBusy(null);
                router.refresh();
                return;
              }
              if (!result.pending) done = true;
              else await new Promise((resolve) => setTimeout(resolve, 2000));
            }
            if (!done) {
              setError(`Day ${day} is still being written. Try again in a minute.`);
              setBusy(null);
              return;
            }
          }
          setBusy(null);
          router.refresh();
        }}
      >
        {busy ?? "Write the remaining days"}
      </button>
      {error ? (
        <p className="alert" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
