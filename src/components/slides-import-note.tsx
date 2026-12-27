"use client";

import { useEffect } from "react";
import { Icon } from "@/components/icon";

export function SlidesImportNote({
  open,
  onDismiss,
}: {
  open: boolean;
  onDismiss: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onDismiss();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onDismiss]);

  if (!open) return null;

  return (
    <div className="slides-import-note" role="status" aria-live="polite">
      <div className="slides-import-note-icon" aria-hidden="true">
        <Icon name="slides" size={18} />
      </div>
      <div className="slides-import-note-body">
        <p className="slides-import-note-text">
          Open Google Slides &rarr; File &rarr; Import slides, and upload this file.
        </p>
        <a
          className="slides-import-note-link"
          href="https://slides.new"
          target="_blank"
          rel="noopener noreferrer"
        >
          Open slides.new
        </a>
      </div>
      <button
        type="button"
        className="slides-import-note-close"
        onClick={onDismiss}
        aria-label="Dismiss Google Slides import note"
      >
        <Icon name="x" size={15} />
      </button>
    </div>
  );
}
