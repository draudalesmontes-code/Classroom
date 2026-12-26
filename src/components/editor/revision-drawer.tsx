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
      className="revision-backdrop"
      role="dialog"
      aria-label="Deck version history"
      onClick={onClose}
    >
      <div
        className="revision-drawer"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="revision-head">
          <div>
            <h2 className="revision-title">Version history</h2>
            <p className="revision-sub">Up to 25 recent checkpoints with 1-click restore.</p>
          </div>
          <button type="button" className="soft" onClick={onClose}>
            Close
          </button>
        </div>

        {loading && <p className="revision-note">Loading checkpoints…</p>}
        {error && <p className="revision-error" role="alert">{error}</p>}
        {!loading && !error && revisions.length === 0 && (
          <p className="revision-note">
            No checkpoints yet. Homeroom saves automatic checkpoints every 10 minutes of active editing and before bulk AI edits.
          </p>
        )}

        <ul className="revision-list">
          {revisions.map((rev) => (
            <li
              key={rev.id}
              className="revision-item"
            >
              <div className="revision-item-text">
                <div className="revision-item-title">{rev.title || "Untitled deck"}</div>
                <div className="revision-sub">
                  {REASON_LABEL[rev.reason]} · v{rev.version} · {rev.slides.length} slides
                </div>
                <div className="revision-sub">
                  {new Date(rev.createdAt).toLocaleString()}
                </div>
              </div>
              <button
                type="button"
                className="soft revision-restore"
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
