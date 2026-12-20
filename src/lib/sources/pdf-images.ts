import { createHash } from "node:crypto";
import { defaultDocumentSourceLine } from "../editor/images";
import type { DocumentImage } from "../editor/types";

const MIN_IMAGE_PX = 48;
const MAX_IMAGES_PER_PDF = 12;
const MAX_PAGES_TO_SCAN = 25;
const MAX_IMAGE_BYTES = 1_500_000;

/**
 * Extracts embedded images from a PDF using unpdf (pure JS/WASM — works on
 * macOS, Linux, and Vercel serverless without native CLI binaries).
 */
export async function extractPdfImages(
  bytes: Uint8Array,
  filename: string,
  options: { maxImages?: number; maxPages?: number; minDimension?: number } = {},
): Promise<DocumentImage[]> {
  const maxImages = options.maxImages ?? MAX_IMAGES_PER_PDF;
  const maxPages = options.maxPages ?? MAX_PAGES_TO_SCAN;
  const minDim = options.minDimension ?? MIN_IMAGE_PX;
  const cleanName = filename.split(/[/\\]/).pop()?.trim() || "document.pdf";

  const { extractImages, getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(bytes));
  const totalPages = Math.min(pdf.numPages, maxPages);
  const seen = new Set<string>();
  const results: DocumentImage[] = [];

  for (let page = 1; page <= totalPages && results.length < maxImages; page += 1) {
    let pageImages;
    try {
      pageImages = await extractImages(pdf, page, { format: "png" });
    } catch {
      continue;
    }
    for (const img of pageImages) {
      if (results.length >= maxImages) break;
      if (!img?.data?.length) continue;
      if (img.width < minDim || img.height < minDim) continue;
      if (img.data.length > MAX_IMAGE_BYTES) continue;

      const hash = createHash("sha256").update(img.data).digest("hex").slice(0, 16);
      if (seen.has(hash)) continue;
      seen.add(hash);

      const url = "data:image/png;base64," + Buffer.from(img.data).toString("base64");
      results.push({
        id: `${cleanName}-p${page}-${hash}`,
        url,
        filename: cleanName,
        pageNumber: page,
        width: img.width,
        height: img.height,
        sourceLine: defaultDocumentSourceLine(cleanName, page),
        alt: `Figure from ${cleanName.replace(/\.pdf$/i, "")}, page ${page}`,
      });
    }
  }

  return results;
}
