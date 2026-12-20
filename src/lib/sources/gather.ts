import { UserError } from "../errors";
import { LIMITS } from "../limits";
import { chunkPlainText } from "./chunk";
import { cleanText } from "./html";
import { extractPdf, looksLikePdf } from "./pdf";
// read-page is server-only, so it loads lazily when a link is pasted.

export type Gathered = {
  kind: "url" | "pdf" | "text";
  title: string;
  url: string | null;
  filename: string | null;
  contentType: string | null;
  bytes: Uint8Array | null;
  chunks: { text: string; pageNumber: number | null; charStart: number | null; charEnd: number | null }[];
};

export async function gatherUrl(url: string): Promise<Gathered> {
  if (url.length > 2000) throw new UserError("One of those links is too long.");
  try {
    const { readPublicPage } = await import("./read-page");
    const page = await readPublicPage(url);
    const chunks = page.pages
      ? page.pages.flatMap((item) => chunkPlainText(item.text, item.pageNumber))
      : chunkPlainText(page.text, null);
    assertEnoughText(chunks.map((chunk) => chunk.text).join(""), page.title);
    return { kind: "url", title: page.title || "Web page", url: page.finalUrl, filename: null, contentType: null, bytes: null, chunks };
  } catch (error) {
    const message = error instanceof UserError ? error.message : "Couldn't read that page.";
    throw new UserError(message + " (" + url.slice(0, 160) + ")");
  }
}

export async function gatherFile(file: File): Promise<Gathered> {
  if (file.size > LIMITS.maxFileBytes) throw new UserError(`${safeFilename(file.name)} is larger than 8 MB.`);
  const filename = safeFilename(file.name);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const pdf = looksLikePdf(bytes) || filename.toLowerCase().endsWith(".pdf") || file.type === "application/pdf";
  const textFile = filename.toLowerCase().endsWith(".txt") || file.type === "text/plain";
  if (pdf) {
    let pages: { pageNumber: number; text: string }[];
    try {
      pages = (await extractPdf(bytes)).pages;
    } catch {
      throw new UserError(`${filename} couldn't be read as a PDF.`);
    }
    const chunks = pages.flatMap((page) => chunkPlainText(page.text, page.pageNumber));
    const title = filename.replace(/\.pdf$/i, "") || "PDF";
    assertEnoughText(chunks.map((chunk) => chunk.text).join(""), title);
    return { kind: "pdf", title, url: null, filename, contentType: "application/pdf", bytes, chunks };
  }
  if (!textFile) throw new UserError(`${filename} needs to be a PDF or a .txt file.`);
  let text = "";
  try {
    text = cleanText(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    throw new UserError(`${filename} is not valid UTF-8 text.`);
  }
  const chunks = chunkPlainText(text, null);
  const title = filename.replace(/\.txt$/i, "") || "Text";
  assertEnoughText(chunks.map((chunk) => chunk.text).join(""), title);
  return { kind: "text", title, url: null, filename, contentType: "text/plain", bytes, chunks };
}

export function assertEnoughText(text: string, name: string): void {
  if (text.trim().length < LIMITS.minSourceChars) {
    throw new UserError(`${name} didn't include enough text to plan from.`);
  }
}

export function safeFilename(name: string): string {
  const base = name.split(/[/\\]/).pop() || "upload";
  const cleaned = base.replace(/[^\w.\- ()]+/g, "").slice(0, 120);
  return cleaned || "upload";
}

