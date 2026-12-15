import { Readability } from "@mozilla/readability";
import { parseHTML } from "linkedom";
import { LIMITS } from "../limits";

const NOISE = [
  "script",
  "style",
  "noscript",
  "svg",
  "iframe",
  "form",
  "nav",
  "footer",
  "aside",
  "[role=navigation]",
  ".navbox",
  ".vertical-navbox",
  ".reflist",
  ".references",
  "ol.references",
  ".mw-references-wrap",
  ".reference",
  ".mw-editsection",
  ".mw-empty-elt",
  "#catlinks",
  ".thumb",
  ".mw-jump-link",
  "#mw-panel",
  "#mw-head",
  ".vector-menu",
  ".vector-header",
  "table.infobox",
  "table.metadata",
  ".hatnote",
  ".shortdescription",
].join(",");

export function extractHtml(html: string, pageUrl: string): { title: string; text: string } {
  const first = parseHTML(html);
  stripNoise(first.document);
  const fromArticle = textFrom(first.document);
  const fallbackTitle = titleFrom(first.document, pageUrl);
  let readable = "";
  let readableTitle = "";
  try {
    const second = parseHTML(html);
    stripNoise(second.document);
    const article = new Readability(second.document as unknown as Document).parse();
    const articleText = article?.textContent ?? "";
    if (articleText) {
      readable = articleText;
      readableTitle = article?.title || "";
    }
  } catch {
    readable = "";
  }
  const text = cleanText(readable.length > fromArticle.length ? readable : fromArticle);
  const title = tidyTitle(readableTitle || fallbackTitle, pageUrl);
  return { title, text };
}

function tidyTitle(title: string, pageUrl: string): string {
  const cleaned = title
    .replace(/\s+/g, " ")
    .replace(/\s+[-|–—]\s+.*\b(wikipedia|encyclopedia)\b.*$/i, "")
    .trim();
  if (!cleaned || (looksLikeNoise(cleaned) && cleaned.length > 80)) return hostOf(pageUrl);
  return cleaned.slice(0, 180);
}

function stripNoise(document: { querySelectorAll: (selector: string) => Iterable<{ remove: () => void }> }): void {
  for (const node of [...document.querySelectorAll(NOISE)]) node.remove();
}

function textFrom(document: { querySelector: (selector: string) => { querySelectorAll: (selector: string) => Iterable<{ textContent: string | null }> } | null }): string {
  const root =
    document.querySelector("article") ||
    document.querySelector("#mw-content-text") ||
    document.querySelector("main") ||
    document.querySelector("body");
  if (!root) return "";
  const nodes = [...root.querySelectorAll("h1, h2, h3, p, li")];
  return nodes
    .map((node) => node.textContent?.replace(/\s+/g, " ").trim() ?? "")
    .map((line) => (/[.!?]$/.test(line) ? line : `${line}.`))
    .filter((line) => line.length > 40 && !looksLikeNoise(line))
    .join("\n\n");
}

function titleFrom(document: { querySelector: (selector: string) => { textContent: string | null } | null }, pageUrl: string): string {
  const heading = document.querySelector("article h1, main h1, h1");
  const titled = document.querySelector("title");
  return heading?.textContent?.trim() || titled?.textContent?.trim() || hostOf(pageUrl);
}

function hostOf(pageUrl: string): string {
  try {
    return new URL(pageUrl).hostname.replace(/^www\./, "");
  } catch {
    return "Source";
  }
}

export function cleanText(text: string): string {
  const kept = text
    .replace(/\u0000/g, "")
    .replace(/\u00a0/g, " ")
    .replace(/\[\d+\]/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .split(/\n+/)
    .map((line) => line.trim())
    .filter((line) => line && !looksLikeNoise(line))
    .join("\n\n")
    .trim();
  return kept.slice(0, LIMITS.maxTextChars);
}

function looksLikeNoise(line: string): boolean {
  if (line.includes("{") || line.includes("}")) return true;
  if (/mw-parser-output|skin-theme|function\s*\(|<\/?[a-z]/i.test(line)) return true;
  if (/archived from the original|retrieved\s+\d|isbn\s*:?\s*\d/i.test(line)) return true;
  if (/^from\s+.+\bwikipedia\b/i.test(line)) return true;
  const letters = line.replace(/[^A-Za-z]/g, "").length;
  return letters < 20 || letters / line.length < 0.5;
}
