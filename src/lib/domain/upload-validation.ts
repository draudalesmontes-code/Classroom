import JSZip from "jszip";
import { err, ok, type AppError, type Result } from "@/lib/domain/result";

export type AllowedUploadKind = "png" | "jpeg" | "webp" | "pdf" | "pptx";

export const MIME_BY_KIND: Record<AllowedUploadKind, string> = {
  png: "image/png",
  jpeg: "image/jpeg",
  webp: "image/webp",
  pdf: "application/pdf",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

export const EXT_BY_KIND: Record<AllowedUploadKind, string[]> = {
  png: [".png"],
  jpeg: [".jpg", ".jpeg"],
  webp: [".webp"],
  pdf: [".pdf"],
  pptx: [".pptx"],
};

export const DEFAULT_MAX_BYTES: Record<AllowedUploadKind, number> = {
  png: 5 * 1024 * 1024,
  jpeg: 5 * 1024 * 1024,
  webp: 5 * 1024 * 1024,
  pdf: 8 * 1024 * 1024,
  pptx: 8 * 1024 * 1024,
};

export interface ValidatedUpload {
  kind: AllowedUploadKind;
  mimeType: string;
  bytes: Uint8Array;
  size: number;
}

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG_MAGIC = [0xff, 0xd8, 0xff];
const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-
const ZIP_MAGIC = [0x50, 0x4b, 0x03, 0x04]; // PK

function startsWithBytes(bytes: Uint8Array, prefix: number[]): boolean {
  if (bytes.length < prefix.length) return false;
  for (let i = 0; i < prefix.length; i++) {
    if (bytes[i] !== prefix[i]) return false;
  }
  return true;
}

function isWebp(bytes: Uint8Array): boolean {
  if (bytes.length < 12) return false;
  // "RIFF" at 0..3 and "WEBP" at 8..11
  return (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  );
}

/** Detect active-content payloads (SVG, HTML, scripts) even when disguised with another extension/MIME. */
export function looksLikeUnsafeMarkup(bytes: Uint8Array): boolean {
  const sample = new TextDecoder("utf-8", { fatal: false })
    .decode(bytes.subarray(0, Math.min(bytes.length, 512)))
    .replace(/^\uFEFF/, "")
    .trimStart()
    .toLowerCase();

  return (
    sample.startsWith("<!doctype html") ||
    sample.startsWith("<html") ||
    sample.startsWith("<svg") ||
    sample.startsWith("<script") ||
    (sample.startsWith("<?xml") && (sample.includes("<svg") || sample.includes("<html")))
  );
}

export function sniffFileKind(bytes: Uint8Array): AllowedUploadKind | "zip" | null {
  if (bytes.length < 4) return null;
  if (looksLikeUnsafeMarkup(bytes)) return null;
  if (startsWithBytes(bytes, PNG_MAGIC)) return "png";
  if (startsWithBytes(bytes, JPEG_MAGIC)) return "jpeg";
  if (isWebp(bytes)) return "webp";
  if (startsWithBytes(bytes, PDF_MAGIC)) return "pdf";
  if (startsWithBytes(bytes, ZIP_MAGIC)) return "zip";
  return null;
}

function normalizeMime(mime?: string): string {
  return (mime ?? "").split(";")[0]!.trim().toLowerCase();
}

function mimeMatchesKind(claimedMime: string, kind: AllowedUploadKind): boolean {
  if (!claimedMime || claimedMime === "application/octet-stream") return true;
  if (kind === "jpeg") return claimedMime === "image/jpeg" || claimedMime === "image/jpg";
  return claimedMime === MIME_BY_KIND[kind];
}

export async function validateUploadedFile(input: {
  bytes: Uint8Array;
  filename: string;
  claimedMime?: string;
  allowed: AllowedUploadKind[];
  maxBytes?: number;
}): Promise<Result<ValidatedUpload, AppError>> {
  const { bytes, filename, allowed } = input;
  const claimedMime = normalizeMime(input.claimedMime);

  if (!bytes || bytes.length === 0) {
    return err("VALIDATION_ERROR", "Uploaded file is empty.");
  }

  // Reject SVG / HTML explicitly by MIME or extension or content sniffing
  const lowerName = filename.toLowerCase();
  if (
    claimedMime === "image/svg+xml" ||
    claimedMime === "text/html" ||
    claimedMime === "application/xhtml+xml" ||
    lowerName.endsWith(".svg") ||
    lowerName.endsWith(".html") ||
    lowerName.endsWith(".htm") ||
    looksLikeUnsafeMarkup(bytes)
  ) {
    return err("VALIDATION_ERROR", "SVG and HTML files are not allowed.");
  }

  const sniffed = sniffFileKind(bytes);
  if (!sniffed) {
    return err("VALIDATION_ERROR", "Unsupported or unrecognized file format.");
  }

  let resolvedKind: AllowedUploadKind;
  if (sniffed === "zip") {
    if (!allowed.includes("pptx")) {
      return err("VALIDATION_ERROR", "ZIP/PPTX files are not allowed for this upload.");
    }
    try {
      const zip = await JSZip.loadAsync(bytes);
      const hasContentTypes = Boolean(zip.file("[Content_Types].xml"));
      const hasPresentation = Boolean(zip.file("ppt/presentation.xml"));
      if (!hasContentTypes || !hasPresentation) {
        return err("VALIDATION_ERROR", "Invalid PowerPoint (.pptx) archive.");
      }
      resolvedKind = "pptx";
    } catch {
      return err("VALIDATION_ERROR", "Corrupted or invalid PowerPoint (.pptx) archive.");
    }
  } else {
    resolvedKind = sniffed;
  }

  if (!allowed.includes(resolvedKind)) {
    return err("VALIDATION_ERROR", `File type ${resolvedKind.toUpperCase()} is not allowed here.`, {
      detectedKind: resolvedKind,
      allowed,
    });
  }

  if (!mimeMatchesKind(claimedMime, resolvedKind)) {
    return err("VALIDATION_ERROR", "File MIME type does not match its binary signature.", {
      claimedMime,
      detectedMime: MIME_BY_KIND[resolvedKind],
    });
  }

  const limit = input.maxBytes ?? DEFAULT_MAX_BYTES[resolvedKind];
  if (bytes.length > limit) {
    return err(
      "VALIDATION_ERROR",
      `File is too large. Maximum allowed size is ${Math.round(limit / (1024 * 1024))} MB.`,
      { size: bytes.length, maxBytes: limit },
    );
  }

  return ok({
    kind: resolvedKind,
    mimeType: MIME_BY_KIND[resolvedKind],
    bytes,
    size: bytes.length,
  });
}
