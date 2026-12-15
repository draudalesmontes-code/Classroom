"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { SlideFrame } from "@/components/slide-frame";

export function PreviewView({
  kicker,
  backHref,
  slides,
}: {
  kicker: string;
  backHref: string;
  slides: { title: string; bullets: string[] }[];
}) {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "ArrowRight") {
        event.preventDefault();
        setIndex((current) => Math.min(slides.length - 1, current + 1));
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        setIndex((current) => Math.max(0, current - 1));
      } else if (event.key === "Escape") {
        event.preventDefault();
        window.location.assign(backHref);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [backHref, slides.length]);
  const slide = slides[index];
  if (!slide) return null;
  return (
    <div className="preview-stage">
      <div className="preview-bar">
        <Link href={backHref}>Back to editor</Link>
        <p className="preview-help">Arrow keys move · Esc exits</p>
        <div className="actions">
          <button className="button ghost" type="button" disabled={index === 0} onClick={() => setIndex((current) => Math.max(0, current - 1))}>
            Previous
          </button>
          <button
            className="button ghost"
            type="button"
            disabled={index === slides.length - 1}
            onClick={() => setIndex((current) => Math.min(slides.length - 1, current + 1))}
          >
            Next
          </button>
        </div>
      </div>
      <SlideFrame variant="preview" kicker={kicker} title={slide.title} bullets={slide.bullets} index={index} total={slides.length} />
    </div>
  );
}
