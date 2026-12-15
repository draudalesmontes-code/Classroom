export function SlideFrame({
  kicker,
  title,
  bullets,
  index,
  total,
  variant = "editor",
}: {
  kicker: string;
  title: string;
  bullets: string[];
  index: number;
  total: number;
  variant?: "editor" | "preview";
}) {
  return (
    <div className={variant === "preview" ? "slide-ratio preview-ratio" : "slide-ratio"}>
      <article className="slide" data-testid="slide-frame" data-index={index}>
        <p className="slide-kicker">{kicker}</p>
        <h2 className="slide-title" data-testid={variant === "preview" ? "preview-title" : "slide-title"}>
          {title}
        </h2>
        <ul className="slide-bullets">
          {bullets.map((bullet, bulletIndex) => (
            <li key={`${bulletIndex}-${bullet.slice(0, 24)}`}>{bullet}</li>
          ))}
        </ul>
        <footer className="slide-footer">
          <span>Homeroom</span>
          <span>
            {index + 1} / {total}
          </span>
        </footer>
      </article>
    </div>
  );
}
