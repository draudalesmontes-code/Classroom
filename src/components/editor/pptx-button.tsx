"use client";
import { useState } from "react";
import { Icon } from "@/components/icon";
import { SlidesImportNote } from "@/components/slides-import-note";
import type { EditorDeck } from "@/lib/editor/types";

type Props = { href?: string; deck?: () => EditorDeck; className?: string };

function filenameFrom(res: Response) {
  const m = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "");
  return m?.[1] ?? "homeroom-deck.pptx";
}

export function PptxButton({ href, deck, className = "button secondary" }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showTip, setShowTip] = useState(false);
  async function download() {
    setBusy(true);
    setError("");
    try {
      const res = href
        ? await fetch(href)
        : await fetch("/api/demo/pptx", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(deck?.()),
          });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "Download failed");
      if (!res.headers.get("content-type")?.includes("presentationml"))
        throw new Error("The server did not return a PowerPoint file. Please refresh and try again.");
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = filenameFrom(res);
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setShowTip(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Download failed");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button
        type="button"
        className={className}
        onClick={download}
        disabled={busy}
        title={error || "Download .pptx tuned for Google Slides and PowerPoint"}
      >
        <Icon name="slides" size={16} />
        {busy ? "Preparing .pptx…" : error ? "Retry .pptx download" : "Export for Google Slides (.pptx)"}
      </button>
      <SlidesImportNote open={showTip} onDismiss={() => setShowTip(false)} />
    </>
  );
}
