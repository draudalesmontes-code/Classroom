import { LIMITS } from "../limits";

export type ChunkDraft = {
  text: string;
  pageNumber: number | null;
  charStart: number | null;
  charEnd: number | null;
};

export function chunkPlainText(text: string, pageNumber: number | null): ChunkDraft[] {
  const clean = text.replace(/\u0000/g, "").replace(/\r/g, "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (!clean) return [];
  const parts: { text: string; start: number; end: number }[] = [];
  const paragraphs = clean.split(/\n\n+/);
  let cursor = 0;
  let buffer = "";
  let bufferStart = 0;
  const push = (value: string, start: number) => {
    const trimmed = value.trim();
    if (!trimmed) return;
    parts.push({ text: trimmed, start, end: start + value.length });
  };
  for (const paragraph of paragraphs) {
    const at = clean.indexOf(paragraph, cursor);
    const start = at === -1 ? cursor : at;
    cursor = start + paragraph.length;
    if ((buffer + "\n\n" + paragraph).length > LIMITS.chunkChars && buffer) {
      push(buffer, bufferStart);
      buffer = paragraph;
      bufferStart = start;
    } else if (!buffer) {
      buffer = paragraph;
      bufferStart = start;
    } else {
      buffer = `${buffer}\n\n${paragraph}`;
    }
    while (buffer.length > LIMITS.chunkChars + 400) {
      const cut = buffer.lastIndexOf(" ", LIMITS.chunkChars);
      const atCut = cut > 400 ? cut : LIMITS.chunkChars;
      push(buffer.slice(0, atCut), bufferStart);
      const rest = buffer.slice(atCut).trimStart();
      bufferStart += buffer.length - rest.length;
      buffer = rest;
    }
  }
  push(buffer, bufferStart);
  return parts.map((part) => ({
    text: part.text,
    pageNumber,
    charStart: part.start,
    charEnd: part.end,
  }));
}

export function evenSample<T>(items: T[], max: number): T[] {
  if (items.length <= max) return items;
  if (max <= 0) return [];
  const picked: T[] = [];
  for (let index = 0; index < max; index += 1) {
    const item = items[Math.floor((index * items.length) / max)];
    if (item !== undefined) picked.push(item);
  }
  return picked;
}

export function limitChunks<T extends { sourceIndex: number }>(chunks: T[], max: number): T[] {
  if (chunks.length <= max) return chunks;
  const groups = new Map<number, T[]>();
  for (const chunk of chunks) {
    const list = groups.get(chunk.sourceIndex) ?? [];
    list.push(chunk);
    groups.set(chunk.sourceIndex, list);
  }
  const perSource = Math.max(1, Math.floor(max / groups.size));
  const picked: T[] = [];
  for (const list of groups.values()) picked.push(...evenSample(list, Math.min(perSource, list.length)));
  return evenSample(picked, max);
}
