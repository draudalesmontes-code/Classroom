import type { SourceChunkInput } from "./ai/types";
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
): Promise<{ prompt: string; chunks: SourceChunkInput[]; titles: string[]; documentImages: DocumentImage[] }> {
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

  return { prompt, chunks, titles: gathered.map((source) => source.title), documentImages };
}
