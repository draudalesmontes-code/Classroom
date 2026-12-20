import { useEffect, useState } from "react";
import { playback } from "@/lib/editor/animations";
import type { EditorSlide } from "@/lib/editor/types";
import { Icon } from "../icon";
import { Slide } from "./slide";

export function Presenter({
  slide,
  theme,
  total,
  go,
  mark,
  exit,
}: {
  theme?: import("@/lib/editor/themes").DeckThemeId;
  slide: EditorSlide;
  total: number;
  go: (index: number) => void;
  mark: () => void;
  exit: () => void;
}) {
  const [group, setGroup] = useState(0);
  function next() {
    if (playback(slide.animations).some((s) => s.group > group)) setGroup(group + 1);
    else if (slide.position + 1 < total) go(slide.position + 1);
    else exit();
  }
  function back() {
    if (group) setGroup(group - 1);
    else if (slide.position) go(slide.position - 1);
  }
  useEffect(() => {
    function key(ev: KeyboardEvent) {
      if (ev.key === "Escape") exit();
      else if (ev.key === "ArrowLeft") back();
      else if ([" ", "ArrowRight"].includes(ev.key)) {
        ev.preventDefault();
        next();
      }
    }
    function fullscreen() {
      if (!document.fullscreenElement) exit();
    }
    document.addEventListener("keydown", key);
    document.addEventListener("fullscreenchange", fullscreen);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("fullscreenchange", fullscreen);
    };
  });
  return (
    <div className="presenter" role="dialog" aria-label="Presentation">
      <div onClick={next}>
        <Slide theme={theme} slide={slide} play={{ steps: slide.animations, group }} />
      </div>
      <div className="row">
        <button aria-label="Previous" onClick={back}>
          <Icon name="back" />
        </button>
        {slide.position + 1} / {total}
        <button aria-label="Next" onClick={next}>
          <Icon name="arrow" />
        </button>
        <button aria-pressed={!!slide.marked} onClick={mark}>
          <Icon name="flag" />
          {slide.marked ? "Section marked" : "Mark this section"}
        </button>
        <button onClick={exit}>
          <Icon name="x" />
          Exit
        </button>
      </div>
    </div>
  );
}
