function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function deckDocument(input: {
  planTitle: string;
  dayIndex: number;
  dayCount: number;
  deckTitle: string;
  slides: { title: string; bullets: string[] }[];
}): string {
  const slides = input.slides
    .map((slide, index) => {
      const bullets = slide.bullets.map((bullet) => `<li>${escapeHtml(bullet)}</li>`).join("");
      return `<section class="slide">
        <p class="kicker">${escapeHtml(input.planTitle)} · Day ${input.dayIndex} of ${input.dayCount}</p>
        <h1>${escapeHtml(slide.title)}</h1>
        <ul>${bullets}</ul>
        <footer><span>Homeroom</span><span>${index + 1} / ${input.slides.length}</span></footer>
      </section>`;
    })
    .join("");
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(input.deckTitle)}</title>
  <style>
    @page { size: 13.333in 7.5in; margin: 0; }
    html, body { margin: 0; background: #efe7d6; color: #1d1914; font-family: "Source Sans 3", "Segoe UI", sans-serif; }
    .slide {
      width: 13.333in;
      height: 7.5in;
      box-sizing: border-box;
      padding: 0.7in 0.8in 0.55in;
      display: flex;
      flex-direction: column;
      break-after: page;
      background:
        radial-gradient(900px 280px at 8% -10%, rgba(29, 92, 64, 0.16), transparent 55%),
        #efe7d6;
    }
    .kicker { margin: 0 0 0.2in; letter-spacing: 0.08em; text-transform: uppercase; color: #1d5c40; font-size: 16px; font-weight: 600; }
    h1 { margin: 0 0 0.35in; font-family: Georgia, "Times New Roman", serif; font-size: 54px; line-height: 1.05; letter-spacing: -0.03em; }
    ul { margin: 0; padding: 0 0 0 0.35in; font-size: 28px; line-height: 1.35; }
    li { margin: 0 0 0.16in; }
    footer { margin-top: auto; display: flex; justify-content: space-between; color: #5e564b; font-size: 16px; }
  </style>
</head>
<body>${slides}</body>
</html>`;
}
