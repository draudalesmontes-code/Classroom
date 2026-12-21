"use client";

import { useEffect, useState } from "react";
import type { DeckRevision } from "@/lib/ports/revision-repository";

interface RevisionDrawerProps {
  open: boolean;
  deckId: string;
  isDemo: boolean;
  onClose: () => void;
  onRestore: (revision: DeckRevision) => Promise<void>;
  loadDemoRevisions?: () => Promise<DeckRevision[]>;
}

const REASON_LABEL: Record<DeckRevision["reason"], string> = {
  auto: "Autosave checkpoint",
  manual: "Manual checkpoint",
  pre_ai: "Before AI edit",
};

export function RevisionDrawer({
  open,
  deckId,
  isDemo,
  onClose,
  onRestore,
  loadDemoRevisions,
}: RevisionDrawerProps) {
  const [revisions, setRevisions] = useState<DeckRevision[]>([]);
  const [loading, setLoading] = useState(false);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setError(null);

    const load = async () => {
      try {
        if (isDemo && loadDemoRevisions) {
          const list = await loadDemoRevisions();
          if (!cancelled) setRevisions(list);
          return;
        }
        if (isDemo) {
          if (!cancelled) setRevisions([]);
          return;
        }
        const res = await fetch(`/api/decks/${encodeURIComponent(deckId)}/revisions`, {
          cache: "no-store",
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(json?.error?.message ?? "Could not load version history.");
        }
        if (!cancelled) setRevisions(Array.isArray(json.revisions) ? json.revisions : []);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Could not load version history.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [open, deckId, isDemo, loadDemoRevisions]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/25"
      role="dialog"
      aria-label="Deck version history"
      onClick={onClose}
    >
      <div
        className="h-full w-full max-w-md bg-white p-5 shadow-xl overflow-y-auto flex flex-col gap-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b pb-3">
          <div>
            <h2 className="text-base font-semibold">Version history</h2>
            <p className="text-xs text-neutral-500">Up to 25 recent checkpoints with 1-click restore.</p>
          </div>
          <button type="button" className="soft" onClick={onClose}>
            Close
          </button>
        </div>

        {loading && <p className="text-sm text-neutral-500">Loading checkpoints…</p>}
        {error && <p className="text-sm text-red-700">{error}</p>}
        {!loading && !error && revisions.length === 0 && (
          <p className="text-sm text-neutral-500">
            No checkpoints yet. Homeroom saves automatic checkpoints every 10 minutes of active editing and before bulk AI edits.
          </p>
        )}

        <ul className="flex flex-col gap-2">
          {revisions.map((rev) => (
            <li
              key={rev.id}
              className="rounded-lg border border-neutral-200 p-3 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="text-sm font-medium truncate">{rev.title || "Untitled deck"}</div>
                <div className="text-xs text-neutral-500">
                  {REASON_LABEL[rev.reason]} · v{rev.version} · {rev.slides.length} slides
                </div>
                <div className="text-xs text-neutral-400">
                  {new Date(rev.createdAt).toLocaleString()}
                </div>
              </div>
              <button
                type="button"
                className="soft shrink-0"
                disabled={restoringId !== null}
                onClick={async () => {
                  setRestoringId(rev.id);
                  try {
                    await onRestore(rev);
                    onClose();
                  } finally {
                    setRestoringId(null);
                  }
                }}
              >
                {restoringId === rev.id ? "Restoring…" : "Restore"}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
