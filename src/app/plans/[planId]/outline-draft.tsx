"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { generateOutline } from "@/app/actions";

export function OutlineDraft({ planId, initialError }: { planId: string; initialError: string | null }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(initialError);
  const [pending, setPending] = useState(!initialError);

  useEffect(() => {
    if (initialError) return;
    let cancel = false;
    async function run(retry: boolean) {
      for (let attempt = 0; attempt < 30 && !cancel; attempt += 1) {
        const result = await generateOutline(planId, retry && attempt === 0);
        if (cancel) return;
        if (!result.ok) {
          setError(result.error);
          setPending(false);
          router.refresh();
          return;
        }
        if (!result.pending) {
          router.refresh();
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }
      if (!cancel) setError("The outline is taking longer than expected. Refresh the page to check again.");
      setPending(false);
    }
    void run(false);
    return () => {
      cancel = true;
    };
  }, [initialError, planId, router]);

  return (
    <section className="panel" aria-live="polite">
      <h1>{pending ? "Drafting the outline" : "The outline needs another try"}</h1>
      <p>{pending ? "Homeroom is reading your sources and splitting them across the days you chose." : error}</p>
      {error ? (
        <button
          className="button"
          type="button"
          onClick={() => {
            setError(null);
            setPending(true);
            void (async () => {
              const result = await generateOutline(planId, true);
              if (!result.ok) {
                setError(result.error);
                setPending(false);
                return;
              }
              if (result.pending) {
                setError("The outline is still drafting. Refresh in a moment.");
                setPending(false);
                return;
              }
              router.refresh();
            })();
          }}
        >
          Try again
        </button>
      ) : null}
    </section>
  );
}
