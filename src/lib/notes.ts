export function httpsHref(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return null;
    if (parsed.username || parsed.password) return null;
    return parsed.href;
  } catch {
    return null;
  }
}

export function citationLabel(
  source: { title: string; kind: string; url: string | null; filename: string | null },
  chunk: { pageNumber: number | null; chunkIndex: number },
): string {
  const where = chunk.pageNumber != null ? `p. ${chunk.pageNumber}` : `chunk ${chunk.chunkIndex + 1}`;
  if (source.kind === "url" && source.url) return `${source.title} (${source.url}), ${where}`;
  return `${source.filename || source.title}, ${where}`;
}

export function composeSpeakerNotes(teaching: string, lines: string[]): string {
  const body = teaching.replace(/\n*Sources:\s*\n[\s\S]*$/i, "").trim();
  if (lines.length === 0) return body;
  return `${body}\n\nSources:\n${lines.map((line) => `• ${line}`).join("\n")}`.trim();
}
