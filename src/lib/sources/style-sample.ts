import JSZip from "jszip";
import { UserError } from "../errors";
import { validateUploadedFile } from "../domain/upload-validation";
import { extractPdf } from "./pdf";

export const MAX_STYLE_SAMPLE_BYTES = 15 * 1024 * 1024; // 15 MB

export type TeachingStyleSample = {
  filename: string;
  kind: "pptx" | "pdf";
  pageCount: number;
  avgWordsPerSlide: number;
  avgLinesPerSlide: number;
  bulletDensity: "concise" | "moderate" | "detailed";
  headings: string[];
  excerpts: string[];
  summary: string;
};

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(d+);/g, (_, code) => {
      const n = Number(code);
      return Number.isFinite(n) ? String.fromCodePoint(n) : "";
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const n = parseInt(hex, 16);
      return Number.isFinite(n) ? String.fromCodePoint(n) : "";
    });
}

function extractPptxSlideLines(xml: string): string[] {
  const paragraphs = xml.match(/<a:p\b[\s\S]*?<\/a:p>/g) ?? [];
  const lines: string[] = [];
  for (const para of paragraphs) {
    const runs = para.match(/<a:t\b[^>]*>([\s\S]*?)<\/a:t>/g) ?? [];
    if (!runs.length) continue;
    const text = runs
      .map((run) => decodeXmlEntities(run.replace(/^<a:t\b[^>]*>|<\/a:t>$/g, "")))
      .join("")
      .replace(/\s+/g, " ")
      .trim();
    if (text) lines.push(text);
  }
  return lines;
}

function countWords(text: string): number {
  const matches = text.trim().match(/\S+/g);
  return matches ? matches.length : 0;
}

function classifyDensity(avgWords: number, avgLines: number): "concise" | "moderate" | "detailed" {
  if (avgWords <= 35 && avgLines <= 5) return "concise";
  if (avgWords >= 80 || avgLines >= 9) return "detailed";
  return "moderate";
}

function buildStyleSample(
  filename: string,
  kind: "pptx" | "pdf",
  slides: { heading: string | null; lines: string[]; wordCount: number }[],
): TeachingStyleSample {
  const nonEmpty = slides.filter((s) => s.lines.length > 0);
  if (!nonEmpty.length) {
    throw new UserError("Could not read any slide text from that teaching style sample.");
  }
  const pageCount = nonEmpty.length;
  const totalWords = nonEmpty.reduce((sum, s) => sum + s.wordCount, 0);
  const totalLines = nonEmpty.reduce((sum, s) => sum + s.lines.length, 0);
  const avgWordsPerSlide = Math.max(1, Math.round(totalWords / pageCount));
  const avgLinesPerSlide = Math.max(1, Math.round((totalLines / pageCount) * 10) / 10);
  const bulletDensity = classifyDensity(avgWordsPerSlide, avgLinesPerSlide);

  const headings: string[] = [];
  for (const slide of nonEmpty) {
    if (slide.heading && headings.length < 6) {
      const clean = slide.heading.slice(0, 90);
      if (!headings.includes(clean)) headings.push(clean);
    }
  }

  const excerpts: string[] = [];
  for (const slide of nonEmpty.slice(0, 4)) {
    const body = slide.lines.slice(1, 4).join(" | ").slice(0, 180);
    if (body) excerpts.push(body);
  }

  const parts: string[] = [
    `Sample deck: ${filename} (${pageCount} ${kind === "pptx" ? "slides" : "pages"}, ~${avgWordsPerSlide} words/slide, ${bulletDensity} density, ~${avgLinesPerSlide} lines/slide).`,
  ];
  if (headings.length) {
    parts.push(`Sample headings: ${headings.join(" -> ")}.`);
  }
  if (excerpts.length) {
    parts.push(`Tone & phrasing examples: ${excerpts.join(" // ")}.`);
  }
  const summary = parts.join(" ").replace(/\s+/g, " ").trim().slice(0, 1400);

  return {
    filename,
    kind,
    pageCount,
    avgWordsPerSlide,
    avgLinesPerSlide,
    bulletDensity,
    headings,
    excerpts,
    summary,
  };
}

export async function extractStyleSampleFromBuffer(
  bytes: Uint8Array,
  filename: string,
  claimedMime?: string,
): Promise<TeachingStyleSample> {
  if (!bytes.byteLength) {
    throw new UserError("The teaching style sample file is empty.");
  }
  if (bytes.byteLength > MAX_STYLE_SAMPLE_BYTES) {
    throw new UserError("Teaching style sample must be 15 MB or smaller.");
  }
  const validated = await validateUploadedFile({
    bytes,
    filename,
    claimedMime,
    allowed: ["pptx", "pdf"],
    maxBytes: MAX_STYLE_SAMPLE_BYTES,
  });
  if (!validated.ok) {
    throw new UserError("Upload a PowerPoint (.pptx) or PDF (.pdf) for your teaching style sample.");
  }
  const isPptx = validated.value.kind === "pptx";

  if (isPptx) {
    let zip: JSZip;
    try {
      zip = await JSZip.loadAsync(bytes);
    } catch {
      throw new UserError("That PowerPoint file could not be opened. Try exporting it as .pptx or .pdf.");
    }
    const slideEntries = Object.keys(zip.files)
      .map((name) => {
        const match = name.match(/^ppt\/slides\/slide(\d+)\.xml$/i);
        return match ? { name, num: Number(match[1]) } : null;
      })
      .filter((entry): entry is { name: string; num: number } => entry !== null)
      .sort((a, b) => a.num - b.num);

    if (!slideEntries.length) {
      throw new UserError("No slides were found inside that .pptx file.");
    }

    const slides: { heading: string | null; lines: string[]; wordCount: number }[] = [];
    for (const entry of slideEntries.slice(0, 60)) {
      const xml = await zip.file(entry.name)!.async("string");
      const lines = extractPptxSlideLines(xml);
      const wordCount = lines.reduce((sum, l) => sum + countWords(l), 0);
      slides.push({ heading: lines[0] ?? null, lines, wordCount });
    }
    return buildStyleSample(filename, "pptx", slides);
  }

  // PDF extraction
  let extracted: { pages: { pageNumber: number; text: string }[] };
  try {
    extracted = await extractPdf(bytes);
  } catch {
    throw new UserError("Could not read text from that PDF teaching style sample.");
  }
  const slides = extracted.pages.slice(0, 60).map((page) => {
    const lines = page.text
      .split(/\r?\n+/)
      .map((line) => line.replace(/\s+/g, " ").trim())
      .filter(Boolean);
    const wordCount = lines.reduce((sum, l) => sum + countWords(l), 0);
    return { heading: lines[0] ?? null, lines, wordCount };
  });
  return buildStyleSample(filename, "pdf", slides);
}

export async function extractStyleSample(file: File): Promise<TeachingStyleSample> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  return extractStyleSampleFromBuffer(bytes, file.name || "style-sample");
}

export function formatStyleSamplePrompt(sample: TeachingStyleSample): string {
  return sample.summary.slice(0, 1500);
}
