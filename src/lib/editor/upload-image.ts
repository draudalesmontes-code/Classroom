import { cleanFilenameAlt } from "./images";

export const MAX_UPLOAD_IMAGE_BYTES = 5 * 1024 * 1024;
export const ALLOWED_UPLOAD_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);
const MAX_DIMENSION = 1600;
const RECOMPRESS_THRESHOLD = 1_500_000;

export function validateUploadFile(file: { type: string; size: number; name: string }): string | null {
  const ext = file.name.toLowerCase().split(".").pop() ?? "";
  const okType =
    ALLOWED_UPLOAD_TYPES.has(file.type) ||
    (!file.type && ["png", "jpg", "jpeg", "webp", "gif"].includes(ext));
  if (!okType) return "Choose a PNG, JPEG, WebP, or GIF image.";
  if (file.size <= 0) return "That file is empty.";
  if (file.size > MAX_UPLOAD_IMAGE_BYTES) return "Choose an image under 5 MB.";
  return null;
}

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Could not read that image."));
    reader.readAsDataURL(file);
  });
}

function loadBitmap(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("That image could not be decoded."));
    img.src = dataUrl;
  });
}

/**
 * Validates an uploaded image file and returns a slide-ready data URL.
 * Converts WebP (unsupported in PowerPoint) and scales down oversized images
 * so they fit cleanly in slide state, PDF, and PowerPoint exports.
 */
export async function prepareUploadedImage(file: File): Promise<{ url: string; alt: string }> {
  const error = validateUploadFile(file);
  if (error) throw new Error(error);
  const rawUrl = await readAsDataUrl(file);
  const alt = cleanFilenameAlt(file.name);
  const isWebp = file.type === "image/webp" || file.name.toLowerCase().endsWith(".webp");
  const isGif = file.type === "image/gif" || file.name.toLowerCase().endsWith(".gif");

  // Keep small GIFs intact unless oversized.
  if (isGif && file.size <= RECOMPRESS_THRESHOLD) {
    return { url: rawUrl, alt };
  }

  try {
    const img = await loadBitmap(rawUrl);
    const needsResize = img.naturalWidth > MAX_DIMENSION || img.naturalHeight > MAX_DIMENSION;
    const needsConvert = isWebp || file.size > RECOMPRESS_THRESHOLD || needsResize;
    if (!needsConvert) return { url: rawUrl, alt };

    const scale = needsResize
      ? Math.min(MAX_DIMENSION / img.naturalWidth, MAX_DIMENSION / img.naturalHeight)
      : 1;
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return { url: rawUrl, alt };
    ctx.drawImage(img, 0, 0, width, height);

    const preferJpeg = file.type === "image/jpeg" || file.size > RECOMPRESS_THRESHOLD;
    const encoded = preferJpeg
      ? canvas.toDataURL("image/jpeg", 0.88)
      : canvas.toDataURL("image/png");
    return { url: encoded, alt };
  } catch {
    if (isWebp) throw new Error("Could not convert that WebP image. Try saving it as PNG or JPEG.");
    return { url: rawUrl, alt };
  }
}

/**
 * Upload a teacher image to private homeroom_assets storage (signed-in users).
 * Falls back to local data URL when running in offline/demo mode.
 */
export async function uploadTeacherImage(
  file: File,
  options: { deckId?: string; isDemo?: boolean } = {},
): Promise<{ url: string; alt: string; storagePath?: string }> {
  const local = await prepareUploadedImage(file);
  if (options.isDemo) return local;

  try {
    const form = new FormData();
    form.set("file", file, file.name || "upload.png");
    if (options.deckId) form.set("deckId", options.deckId);
    const res = await fetch("/api/assets/upload", { method: "POST", body: form });
    if (res.ok) {
      const json = (await res.json()) as { path: string; url: string };
      return {
        url: json.url,
        alt: local.alt,
        storagePath: json.path,
      };
    }
  } catch {
    // Fall back to processed local payload if offline so teachers never lose their image.
  }
  return local;
}
