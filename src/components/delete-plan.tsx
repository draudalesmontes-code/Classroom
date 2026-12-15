"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { removePlan } from "@/app/actions";

export function DeletePlanButton({ planId, label = "Remove" }: { planId: string; label?: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  return (
    <button
      type="button"
      className="text-button"
      disabled={pending}
      onClick={async () => {
        if (!window.confirm("Remove this plan and its decks?")) return;
        setPending(true);
        const result = await removePlan(planId);
        if (!result.ok) {
          window.alert(result.error);
          setPending(false);
          return;
        }
        router.push("/");
        router.refresh();
      }}
    >
      {pending ? "Removing…" : label}
    </button>
  );
}
