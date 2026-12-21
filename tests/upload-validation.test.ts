import assert from "node:assert/strict";
import test from "node:test";
import JSZip from "jszip";
import { validateUploadedFile } from "../src/lib/domain/upload-validation";

const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
const JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
const WEBP_BYTES = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50]);
const PDF_BYTES = new TextEncoder().encode("%PDF-1.7\n1 0 obj\n<<>>\nendobj\n");

async function makeValidPptxBytes(): Promise<Uint8Array> {
  const zip = new JSZip();
  zip.file("[Content_Types].xml", "<Types></Types>");
  zip.file("ppt/presentation.xml", "<p:presentation></p:presentation>");
  return zip.generateAsync({ type: "uint8array" });
}

test("validateUploadedFile accepts valid PNG, JPEG, WebP, PDF, and PPTX files", async () => {
  const png = await validateUploadedFile({
    bytes: PNG_BYTES,
    filename: "leaf.png",
    claimedMime: "image/png",
    allowed: ["png", "jpeg", "webp"],
  });
  assert.equal(png.ok, true);
  if (png.ok) assert.equal(png.value.kind, "png");

  const jpeg = await validateUploadedFile({
    bytes: JPEG_BYTES,
    filename: "photo.jpg",
    claimedMime: "image/jpeg",
    allowed: ["png", "jpeg", "webp"],
  });
  assert.equal(jpeg.ok, true);
  if (jpeg.ok) assert.equal(jpeg.value.kind, "jpeg");

  const webp = await validateUploadedFile({
    bytes: WEBP_BYTES,
    filename: "diagram.webp",
    claimedMime: "image/webp",
    allowed: ["png", "jpeg", "webp"],
  });
  assert.equal(webp.ok, true);
  if (webp.ok) assert.equal(webp.value.kind, "webp");

  const pdf = await validateUploadedFile({
    bytes: PDF_BYTES,
    filename: "handout.pdf",
    claimedMime: "application/pdf",
    allowed: ["pdf", "pptx"],
  });
  assert.equal(pdf.ok, true);
  if (pdf.ok) assert.equal(pdf.value.kind, "pdf");

  const pptx = await validateUploadedFile({
    bytes: await makeValidPptxBytes(),
    filename: "lesson.pptx",
    claimedMime: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    allowed: ["pdf", "pptx"],
  });
  assert.equal(pptx.ok, true);
  if (pptx.ok) assert.equal(pptx.value.kind, "pptx");
});

test("validateUploadedFile rejects spoofed MIME types, SVG, HTML, oversized files, and bogus ZIPs", async () => {
  // Spoofed MIME: PNG bytes claiming PDF
  const spoofed = await validateUploadedFile({
    bytes: PNG_BYTES,
    filename: "fake.pdf",
    claimedMime: "application/pdf",
    allowed: ["png", "pdf"],
  });
  assert.equal(spoofed.ok, false);
  if (!spoofed.ok) assert.equal(spoofed.error.code, "VALIDATION_ERROR");

  // SVG payload disguised as .png
  const svg = await validateUploadedFile({
    bytes: new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'),
    filename: "evil.png",
    claimedMime: "image/png",
    allowed: ["png", "jpeg", "webp"],
  });
  assert.equal(svg.ok, false);

  // HTML payload disguised as .pdf
  const html = await validateUploadedFile({
    bytes: new TextEncoder().encode("<!doctype html><html><body><script>alert(1)</script></body></html>"),
    filename: "notes.pdf",
    claimedMime: "application/pdf",
    allowed: ["pdf"],
  });
  assert.equal(html.ok, false);

  // Oversized image (> maxBytes)
  const big = new Uint8Array(2048);
  big.set(PNG_BYTES, 0);
  const oversized = await validateUploadedFile({
    bytes: big,
    filename: "huge.png",
    claimedMime: "image/png",
    allowed: ["png"],
    maxBytes: 1024,
  });
  assert.equal(oversized.ok, false);

  // Plain ZIP without [Content_Types].xml / ppt/presentation.xml
  const bogusZip = new JSZip();
  bogusZip.file("readme.txt", "not a pptx");
  const bogusRes = await validateUploadedFile({
    bytes: await bogusZip.generateAsync({ type: "uint8array" }),
    filename: "fake.pptx",
    allowed: ["pptx"],
  });
  assert.equal(bogusRes.ok, false);
});
