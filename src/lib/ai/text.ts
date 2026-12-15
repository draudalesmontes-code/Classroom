const STOP = new Set([
  "which", "their", "there", "about", "these", "those", "where", "when", "what", "would",
  "could", "should", "because", "while", "after", "before", "other", "into", "from", "with",
  "that", "this", "have", "been", "were", "they", "them", "your", "students", "explain",
]);

export function words(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 4 && !STOP.has(word));
}

export function sentences(text: string): string[] {
  return text
    .split(/\n+/)
    .flatMap((line) => line.replace(/\s+/g, " ").trim().split(/(?<=[.!?])\s+/))
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length >= 40 && sentence.length <= 280 && usableClaim(sentence));
}

export function windows(text: string, size: number): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length < 30) return clean ? [clean] : [];
  const out: string[] = [];
  const step = Math.max(40, Math.floor(size * 0.85));
  for (let index = 0; index < clean.length && out.length < 24; index += step) {
    const slice = clean.slice(index, index + size).trim();
    if (slice.length > 30 && usableClaim(slice)) out.push(slice);
  }
  return out;
}

export function claimPool(chunks: { id: string; text: string }[]): { text: string; chunkId: string }[] {
  const pool: { text: string; chunkId: string }[] = [];
  for (const chunk of chunks) {
    const bits = sentences(chunk.text);
    const used = bits.length > 0 ? bits : windows(chunk.text, 180);
    for (const text of used) pool.push({ text, chunkId: chunk.id });
  }
  if (pool.length >= 8) return pool;
  for (const chunk of chunks) {
    for (const text of windows(chunk.text, 90)) pool.push({ text, chunkId: chunk.id });
  }
  return pool;
}

export function shortTitle(text: string, fallback: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  const clause = clean.split(/[,:;.!?]/)[0]?.trim() || clean;
  const wordsOnly = (clause.length >= 12 && clause.length <= 70 ? clause : clean).split(" ").slice(0, 7).join(" ");
  const trimmed = wordsOnly.replace(/[.,:;]+$/, "");
  return (trimmed.length >= 8 ? trimmed : fallback).slice(0, 90);
}

function usableClaim(text: string): boolean {
  if (text.includes("{") || text.includes("}") || /mw-parser-output|skin-theme/.test(text)) return false;
  if (/archived from the original|retrieved\s+\d|isbn\s*:?\s*\d/i.test(text)) return false;
  const letters = text.replace(/[^A-Za-z]/g, "").length;
  return letters >= 20 && letters / text.length > 0.55;
}
