import "server-only";

import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { countPlans, insertSourcedPlan, type StoredSource } from "../data";
import { UserError } from "../errors";
import { LIMITS } from "../limits";
import { createClient } from "../supabase/server";
import { chunkPlainText, limitChunks } from "./chunk";
import { cleanText } from "./html";
import { extractPdf, looksLikePdf } from "./pdf";
import { readPublicPage } from "./read-page";

type Gathered = {
  kind: "url" | "pdf" | "text";
  title: string;
  url: string | null;
  filename: string | null;
  contentType: string | null;
  bytes: Uint8Array | null;
  chunks: { text: string; pageNumber: number | null; charStart: number | null; charEnd: number | null }[];
};

export async function ingestPlan(teacherId: string, formData: FormData): Promise<string> {
  const title = String(formData.get("title") ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, LIMITS.maxTitle);
  const dayCount = Number(formData.get("days"));
  if (!Number.isInteger(dayCount) || dayCount < LIMITS.minDays || dayCount > LIMITS.maxDays) {
    throw new UserError("Choose between 1 and 5 days.");
  }
  const urls = [formData.get("url1"), formData.get("url2"), formData.get("url3")]
    .map((value) => String(value ?? "").trim())
    .filter(Boolean);
  if (urls.length > LIMITS.maxUrls) throw new UserError("Paste up to 3 links.");
  const files = formData.getAll("files").filter((item): item is File => item instanceof File && item.size > 0);
  if (files.length > LIMITS.maxFiles) throw new UserError("Upload up to 2 files.");
  const promptOnly = urls.length + files.length === 0;
  const prompt = String(formData.get("teaching") ?? "").trim().slice(0, 4000) || title;
  if (promptOnly && !prompt) throw new UserError("Enter a topic, paste a link or attach a file.");
  if ((await countPlans(teacherId)) >= LIMITS.maxPlans) {
    throw new UserError("This shelf already has 40 plans. Remove one from the home screen before adding another.");
  }

  const gathered: Gathered[] = [];
  if (promptOnly) {
    gathered.push({
      kind: "text", title: "Teacher prompt", url: null, filename: null,
      bytes: null, contentType: "text/plain", chunks: chunkPlainText(prompt, null),
    });
  }
  for (const url of urls) {
    if (url.length > 2000) throw new UserError("One of those links is too long.");
    try {
      const page = await readPublicPage(url);
      const chunks = page.pages
        ? page.pages.flatMap((item) => chunkPlainText(item.text, item.pageNumber))
        : chunkPlainText(page.text, null);
      assertEnoughText(chunks.map((chunk) => chunk.text).join(""), page.title);
      gathered.push({
        kind: "url",
        title: page.title || "Web page",
        url: page.finalUrl,
        filename: null,
        contentType: null,
        bytes: null,
        chunks,
      });
    } catch (error) {
      const message = error instanceof UserError ? error.message : "Couldn't read that page.";
      throw new UserError(`${message} (${url.slice(0, 160)})`);
    }
  }
  for (const file of files) gathered.push(await gatherFile(file));
  const total = gathered.reduce((sum, source) => sum + source.chunks.reduce((inner, chunk) => inner + chunk.text.length, 0), 0);
  if (!promptOnly && total < LIMITS.minPlanChars) {
    throw new UserError("Those sources are too short to plan a lesson. Try a fuller article or a longer file.");
  }

  const supabase = await createClient();
  if (!supabase) throw new UserError("Homeroom is not connected to Supabase yet.");
  const flat = gathered.flatMap((source, sourceIndex) => source.chunks.map((chunk) => ({ ...chunk, sourceIndex })));
  const kept = new Set(limitChunks(flat, LIMITS.maxChunks));
  const planId = randomUUID();
  const uploaded: string[] = [];
  const sources: StoredSource[] = [];
  try {
    for (let position = 0; position < gathered.length; position += 1) {
      const source = gathered[position]!;
      const sourceId = randomUUID();
      let storagePath: string | null = null;
      if (source.bytes && source.filename) {
        storagePath = `${teacherId}/${planId}/${position}-${source.filename}`;
        const { error } = await supabase.storage.from("sources").upload(storagePath, source.bytes, {
          contentType: source.contentType ?? "application/octet-stream",
          upsert: false,
        });
        if (error) {
          if (/bucket not found|not found/i.test(error.message)) {
            throw new UserError("The private sources bucket is missing. Create it in Supabase Storage before uploading files.");
          }
          throw new UserError("That file couldn't be stored. Try again.");
        }
        uploaded.push(storagePath);
      }
      const chunks = flat.filter((chunk) => chunk.sourceIndex === position && kept.has(chunk));
      sources.push({
        id: sourceId,
        kind: source.kind,
        title: source.title,
        url: source.url,
        filename: source.filename,
        storagePath,
        position,
        chunks: chunks.map((chunk, chunkIndex) => ({
          id: randomUUID(),
          text: chunk.text,
          pageNumber: chunk.pageNumber,
          chunkIndex,
          charStart: chunk.charStart,
          charEnd: chunk.charEnd,
        })),
      });
    }
    await insertSourcedPlan(teacherId, { id: planId, title, dayCount, sources });
  } catch (error) {
    await removeUploads(supabase, uploaded);
    throw error;
  }
  return planId;
}

async function gatherFile(file: File): Promise<Gathered> {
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

function assertEnoughText(text: string, name: string): void {
  if (text.trim().length < LIMITS.minSourceChars) {
    throw new UserError(`${name} didn't include enough text to plan from.`);
  }
}

function safeFilename(name: string): string {
  const base = name.split(/[/\\]/).pop() || "upload";
  const cleaned = base.replace(/[^\w.\- ()]+/g, "").slice(0, 120);
  return cleaned || "upload";
}

async function removeUploads(supabase: SupabaseClient, paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  await supabase.storage.from("sources").remove(paths);
}
