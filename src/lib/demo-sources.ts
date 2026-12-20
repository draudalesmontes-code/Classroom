import type { SourceChunkInput } from "./ai/types";
import type { AddedContext, ContextSource } from "./editor/context-files";
import type { DocumentImage } from "./editor/types";
import { UserError } from "./errors";
import { parseTeachingField } from "./home";
import { LIMITS } from "./limits";
import { limitChunks } from "./sources/chunk";
import { gatherFile, gatherUrl, type Gathered } from "./sources/gather";
import { extractPdfImages } from "./sources/pdf-images";

/** Reads attached PDF/.txt files and pasted https links without Supabase. */
export async function gatherDemoSources(
  form: FormData,
): Promise<{
  prompt: string;
  chunks: SourceChunkInput[];
  titles: string[];
  documentImages: DocumentImage[];
  contextSources: ContextSource[];
}> {
  const teaching = String(form.get("teaching") ?? "").trim().slice(0, 4000);
  const { title, urls } = parseTeachingField(teaching);
  const files = form
    .getAll("files")
    .filter(
      (item): item is File =>
        typeof item === "object" && item !== null && "arrayBuffer" in item && (item as File).size > 0,
    );
  if (urls.length > LIMITS.maxUrls) throw new UserError("Paste up to 3 links.");
  if (files.length > LIMITS.maxFiles) throw new UserError("Attach up to 2 files.");
  const gathered: Gathered[] = [];
  for (const url of urls) gathered.push(await gatherUrl(url));
  for (const file of files) gathered.push(await gatherFile(file));
  const prompt = title || teaching || gathered.map((source) => source.title).join(", ");
  if (!prompt) throw new UserError("Enter a topic, paste a link or attach a PDF or text file.");
  const flat = gathered.flatMap((source, sourceIndex) => source.chunks.map((chunk) => ({ ...chunk, sourceIndex })));
  const kept = limitChunks(flat, LIMITS.maxChunks);
  const chunks: SourceChunkInput[] = kept.map((chunk, index) => {
    const source = gathered[chunk.sourceIndex];
    return {
      id: `src-${chunk.sourceIndex}-${index}`,
      text: chunk.text,
      chunkIndex: index,
      pageNumber: chunk.pageNumber,
      filename: source.filename,
      sourceTitle: source.title,
      sourceKind: source.kind,
      url: source.url,
    };
  });

  const documentImages: DocumentImage[] = [];
  for (const source of gathered) {
    if (source.kind === "pdf" && source.bytes && source.filename) {
      try {
        const imgs = await extractPdfImages(source.bytes, source.filename);
        documentImages.push(...imgs);
      } catch {
        // Never block lesson planning if a PDF has unsupported image streams.
      }
    }
  }

  const contextSources = gathered.map((source, index) => toContextSource(source, `src-${index}`));
  return { prompt, chunks, titles: gathered.map((source) => source.title), documentImages, contextSources };
}

function toContextSource(source: Gathered, id: string): ContextSource {
  return { id, kind: source.kind, title: source.title, url: source.url, filename: source.filename };
}

/** Reads one added file or https link for Context & files. Chunk ids start with the source id. */
export async function gatherAddedContext(input: { file?: File | null; url?: string | null }, id: string): Promise<AddedContext> {
  const url = input.url?.trim();
  let source: Gathered;
  if (input.file && input.file.size > 0) source = await gatherFile(input.file);
  else if (url) {
    if (!/^https:\/\//i.test(url)) throw new UserError("Links need to start with https://");
    source = await gatherUrl(url);
  } else throw new UserError("Choose a PDF or .txt file, or paste an https:// link.");
  const chunks: SourceChunkInput[] = limitChunks(
    source.chunks.map((chunk) => ({ ...chunk, sourceIndex: 0 })),
    LIMITS.maxChunks,
  ).map((chunk, index) => ({
    id: `${id}-${index}`,
    text: chunk.text,
    chunkIndex: index,
    pageNumber: chunk.pageNumber,
    filename: source.filename,
    sourceTitle: source.title,
    sourceKind: source.kind,
    url: source.url,
  }));
  let documentImages: DocumentImage[] = [];
  if (source.kind === "pdf" && source.bytes && source.filename) {
    try {
      documentImages = await extractPdfImages(source.bytes, source.filename);
    } catch {
      documentImages = [];
    }
  }
  return { source: toContextSource(source, id), chunks, documentImages };
}
