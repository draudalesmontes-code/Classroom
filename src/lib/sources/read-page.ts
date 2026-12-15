import "server-only";

import { UserError } from "../errors";
import { LIMITS } from "../limits";
import { cleanText, extractHtml } from "./html";
import { extractPdf } from "./pdf";
import { assertPublicHttpsUrl } from "./safe-url";

const MAX_REDIRECTS = 3;

export type PublicPage = {
  finalUrl: string;
  title: string;
  kind: "html" | "text" | "pdf";
  text: string;
  pages: { pageNumber: number; text: string }[] | null;
};

export async function readPublicPage(raw: string): Promise<PublicPage> {
  let current = await assertPublicHttpsUrl(raw);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    let response: Response;
    try {
      response = await fetch(current, {
        cache: "no-store",
        redirect: "manual",
        signal: AbortSignal.timeout(15_000),
        headers: {
          accept: "text/html,application/xhtml+xml,text/plain,application/pdf;q=0.8",
          "user-agent": "Homeroom/0.1 (teacher lesson planner; single-page fetch)",
        },
      });
    } catch {
      throw new UserError("That page took too long to answer or couldn't be reached.");
    }
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location || hop === MAX_REDIRECTS) throw new UserError("That link redirected too many times.");
      let next: string;
      try {
        next = new URL(location, current).href;
      } catch {
        throw new UserError("That link redirected to an address Homeroom couldn't read.");
      }
      current = await assertPublicHttpsUrl(next);
      continue;
    }
    if (response.status === 404) throw new UserError("That page was not found.");
    if (response.status === 401 || response.status === 403) throw new UserError("That page isn't publicly readable.");
    if (!response.ok) throw new UserError("That page returned an error.");
    const bytes = await readLimited(response, LIMITS.maxPageBytes);
    const type = (response.headers.get("content-type") || "").toLowerCase();
    const path = new URL(current).pathname;
    if (type.includes("pdf") || /\.pdf$/i.test(path)) {
      try {
        const extracted = await extractPdf(bytes);
        const text = extracted.pages.map((page) => page.text).join("\n\n");
        if (!text.trim()) throw new UserError("That PDF didn't include text Homeroom could read.");
        return {
          finalUrl: current,
          title: titleFromUrl(current),
          kind: "pdf",
          text: cleanText(text),
          pages: extracted.pages,
        };
      } catch (error) {
        if (error instanceof UserError) throw error;
        throw new UserError("That PDF couldn't be read.");
      }
    }
    const decoded = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
    if (looksBinary(decoded)) throw new UserError("That page isn't an article, a text page, or a PDF.");
    if (type.includes("html") || type.includes("xml") || decoded.trimStart().startsWith("<")) {
      const article = extractHtml(decoded, current);
      if (article.text.length < LIMITS.minSourceChars) {
        throw new UserError("That page didn't include enough article text. Try a fuller public page.");
      }
      return { finalUrl: current, title: article.title, kind: "html", text: article.text, pages: null };
    }
    if (type.includes("text/plain") || type.startsWith("text/") || type === "") {
      const text = cleanText(decoded);
      if (text.length < LIMITS.minSourceChars) throw new UserError("That page didn't include enough text.");
      return { finalUrl: current, title: titleFromUrl(current), kind: "text", text, pages: null };
    }
    throw new UserError("That page isn't an article, a text page, or a PDF.");
  }
  throw new UserError("That link redirected too many times.");
}

function titleFromUrl(pageUrl: string): string {
  try {
    const url = new URL(pageUrl);
    const slug = url.pathname.split("/").filter(Boolean).pop() || url.hostname;
    return decodeURIComponent(slug).replace(/[-_]+/g, " ").slice(0, 180);
  } catch {
    return "Source";
  }
}

async function readLimited(response: Response, max: number): Promise<Uint8Array> {
  const reader = response.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    total += value.byteLength;
    if (total > max) {
      await reader.cancel().catch(() => undefined);
      throw new UserError("That page is too large to read. Try a shorter article or a PDF under a few megabytes.");
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

function looksBinary(text: string): boolean {
  let odd = 0;
  const sample = Math.min(text.length, 2000);
  for (let index = 0; index < sample; index += 1) {
    const code = text.charCodeAt(index);
    if (code === 0 || (code < 9) || (code > 13 && code < 32)) odd += 1;
  }
  return odd > 20;
}
