import { LIMITS } from "../limits";

export async function extractPdf(bytes: Uint8Array): Promise<{ pages: { pageNumber: number; text: string }[] }> {
  const { extractText, getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(bytes));
  const result = await extractText(pdf, { mergePages: false });
  const texts = Array.isArray(result.text) ? result.text : [String(result.text ?? "")];
  let used = 0;
  const pages: { pageNumber: number; text: string }[] = [];
  for (let index = 0; index < texts.length; index += 1) {
    if (used >= LIMITS.maxTextChars) break;
    const room = LIMITS.maxTextChars - used;
    const text = String(texts[index] ?? "")
      .replace(/\u0000/g, "")
      .replace(/[ \t]+\n/g, "\n")
      .trim()
      .slice(0, room);
    used += text.length;
    if (text) pages.push({ pageNumber: index + 1, text });
  }
  return { pages };
}

export function looksLikePdf(bytes: Uint8Array): boolean {
  return bytes.length >= 5 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
}
