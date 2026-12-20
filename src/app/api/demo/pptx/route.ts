import { NextResponse } from "next/server";
import { z } from "zod";
import { deckToPptx, pptxFilename, PPTX_MIME } from "@/lib/export/pptx";
import { fonts, layouts, themes } from "@/lib/editor/themes";
import type { EditorDeck } from "@/lib/editor/types";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

const ids = <T extends object>(o: T) => Object.keys(o) as [keyof T & string, ...(keyof T & string)[]];
const style = z
  .object({
    fontFamily: z.enum(ids(fonts)).optional(),
    fontSize: z.number().min(8).max(400).optional(),
    bold: z.boolean().optional(),
    italic: z.boolean().optional(),
    underline: z.boolean().optional(),
    strikethrough: z.boolean().optional(),
    color: z.string().regex(/^#[0-9a-fA-F]{3,6}$/).optional(),
    highlight: z.boolean().optional(),
    highlightColor: z.string().regex(/^#[0-9a-fA-F]{3,6}$/).optional(),
    align: z.enum(["left", "center", "right"]).optional(),
    listType: z.enum(["bullet", "number", "none"]).optional(),
    callout: z.boolean().optional(),
  })
  .optional();
const element = z.object({
  id: z.string().max(200),
  kind: z.enum(["title", "body", "bullet", "image"]),
  text: z.string().max(5000),
  position: z.number(),
  style,
});
const citation = z.looseObject({
  labelTitle: z.string().max(500).catch(""),
  url: z.string().max(2000).nullable().catch(null),
  filename: z.string().max(500).nullable().catch(null),
  pageNumber: z.number().nullable().catch(null),
});
const image = z.looseObject({
  url: z.string().max(12_000_000),
  alt: z.string().max(1000).catch(""),
  sourceLine: z.string().max(1000).catch(""),
});
const deckSchema = z.object({
  id: z.string().max(200).catch("demo"),
  title: z.string().max(300).catch("Homeroom deck"),
  theme: z.enum(ids(themes)).optional().catch(undefined),
  slides: z
    .array(
      z.object({
        id: z.string().max(200),
        position: z.number(),
        layout: z.enum(ids(layouts)).optional().catch(undefined),
        elements: z.array(element).max(60),
        notes: z.string().max(20000).catch(""),
        image: image.optional().nullable(),
        citations: z.array(citation).max(200).catch([]),
      }),
    )
    .min(1)
    .max(100),
});

export async function POST(request: Request) {
  if (process.env.NODE_ENV === "production" && process.env.HOMEROOM_DEMO !== "1") {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "Send the deck as JSON." }, { status: 400 });
  }
  const parsed = deckSchema.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: "That deck couldn't be read." }, { status: 400 });
  const d = parsed.data;
  const deck = {
    ...d,
    slides: d.slides.map((s) => ({ ...s, image: s.image ?? undefined, locked: false, animations: [] })),
  } as unknown as EditorDeck;
  try {
    const bytes = await deckToPptx(deck);
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "Content-Type": PPTX_MIME,
        "Content-Disposition": 'attachment; filename="' + pptxFilename(deck.title) + '"',
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("pptx", error instanceof Error ? error.message.slice(0, 200) : "error");
    return NextResponse.json({ error: "The PowerPoint couldn't be built." }, { status: 500 });
  }
}
