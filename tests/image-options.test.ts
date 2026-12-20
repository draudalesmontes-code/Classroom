import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";
import JSZip from "jszip";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { MockEditor } from "../src/lib/ai/mock-editor";
import {
  cleanFilenameAlt,
  DEFAULT_UPLOAD_SOURCE,
  defaultDocumentSourceLine,
  documentImagePick,
  uploadedImage,
  withImage,
} from "../src/lib/editor/images";
import { validateUploadFile } from "../src/lib/editor/upload-image";
import { textElements, type EditorDeck } from "../src/lib/editor/types";
import { deckToPptx, loadImage } from "../src/lib/export/pptx";
import { extractPdfImages } from "../src/lib/sources/pdf-images";

/** Build a valid single-page PDF containing RGB image XObjects of the requested sizes. */
function buildPdfWithImages(specs: { w: number; h: number; r: number; g: number; b: number }[]): Uint8Array {
  const objs: Buffer[] = [];
  objs.push(Buffer.from("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n"));
  objs.push(Buffer.from("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n"));

  const xobjectRefs = specs.map((_, i) => `/Im${i} ${4 + i} 0 R`).join(" ");
  const contentObjNum = 4 + specs.length;
  objs.push(
    Buffer.from(
      `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 300] /Resources << /XObject << ${xobjectRefs} >> >> /Contents ${contentObjNum} 0 R >>\nendobj\n`,
    ),
  );

  for (let i = 0; i < specs.length; i += 1) {
    const { w, h, r, g, b } = specs[i]!;
    const rgb = new Uint8Array(w * h * 3);
    for (let p = 0; p < w * h; p += 1) {
      rgb[p * 3] = r;
      rgb[p * 3 + 1] = g;
      rgb[p * 3 + 2] = b;
    }
    const header = Buffer.from(
      `${4 + i} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Length ${rgb.length} >>\nstream\n`,
    );
    const footer = Buffer.from("\nendstream\nendobj\n");
    objs.push(Buffer.concat([header, Buffer.from(rgb), footer]));
  }

  const drawOps = specs.map((_, i) => `q 80 0 0 80 ${20 + i * 90} 50 cm /Im${i} Do Q`).join("\n");
  objs.push(
    Buffer.from(
      `${contentObjNum} 0 obj\n<< /Length ${drawOps.length} >>\nstream\n${drawOps}\nendstream\nendobj\n`,
    ),
  );

  const parts: Buffer[] = [Buffer.from("%PDF-1.4\n")];
  const offsets: number[] = [];
  let pos = parts[0]!.length;
  for (const obj of objs) {
    offsets.push(pos);
    parts.push(obj);
    pos += obj.length;
  }
  const xrefPos = pos;
  let xref = `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) xref += String(off).padStart(10, "0") + " 00000 n \n";
  xref += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  parts.push(Buffer.from(xref));
  return new Uint8Array(Buffer.concat(parts));
}

test("upload and document image helpers enforce mandatory source lines and validate files", () => {
  assert.equal(cleanFilenameAlt("cell_wall-diagram.png"), "cell wall diagram");
  assert.equal(defaultDocumentSourceLine("biology-notes.pdf", 3), "From biology-notes.pdf, page 3");
  assert.equal(defaultDocumentSourceLine("biology-notes.pdf", null), "From biology-notes.pdf");

  const upDefault = uploadedImage("data:image/png;base64,abc", "  ", "   ");
  assert.equal(upDefault.sourceKind, "upload");
  assert.equal(upDefault.sourceLine, DEFAULT_UPLOAD_SOURCE);
  assert.equal(upDefault.alt, "Uploaded image");

  const upCustom = uploadedImage("data:image/png;base64,abc", "Cell diagram", "Photo by Ms. Rivera");
  assert.equal(upCustom.sourceLine, "Photo by Ms. Rivera");
  assert.equal(upCustom.alt, "Cell diagram");

  assert.equal(validateUploadFile({ type: "image/png", size: 1024, name: "a.png" }), null);
  assert.equal(validateUploadFile({ type: "image/webp", size: 2048, name: "a.webp" }), null);
  assert.match(validateUploadFile({ type: "application/pdf", size: 1024, name: "a.pdf" }) ?? "", /PNG, JPEG, WebP, or GIF/);
  assert.match(validateUploadFile({ type: "image/png", size: 6 * 1024 * 1024, name: "big.png" }) ?? "", /under 5 MB/);
});

test("extractPdfImages pulls meaningful embedded PNGs, skips tiny icons, and deduplicates", async () => {
  const pdf = buildPdfWithImages([
    { w: 64, h: 64, r: 40, g: 160, b: 90 }, // valid image 1
    { w: 64, h: 64, r: 40, g: 160, b: 90 }, // duplicate of image 1
    { w: 16, h: 16, r: 200, g: 50, b: 50 }, // too small (<48px)
    { w: 80, h: 60, r: 30, g: 90, b: 200 }, // valid image 2
  ]);
  const images = await extractPdfImages(pdf, "ecosystems-handout.pdf");
  assert.equal(images.length, 2);
  assert.equal(images[0]!.filename, "ecosystems-handout.pdf");
  assert.equal(images[0]!.pageNumber, 1);
  assert.equal(images[0]!.sourceLine, "From ecosystems-handout.pdf, page 1");
  assert.match(images[0]!.url, /^data:image\/png;base64,/);
  assert.equal(images[1]!.width, 80);
  assert.equal(images[1]!.height, 60);

  const pick = documentImagePick(images[0]!);
  assert.equal(pick.sourceKind, "document");
  assert.equal(pick.sourceLine, "From ecosystems-handout.pdf, page 1");
});

test("AI illustration generates 1 image per call and respects remaining allowance", async () => {
  const editor = new MockEditor();
  const one = await editor.generateIllustration({
    instruction: "Chloroplast diagram",
    description: "Chloroplast diagram",
    lesson_context: "Grade 7 Biology",
    targets: [],
    remaining: 5,
  });
  assert.equal(one.sourceKind, "ai");
  assert.equal(one.sourceLine, "AI-generated illustration");
  assert.ok(one.url.startsWith("data:image/"));

  await assert.rejects(
    () =>
      editor.generateIllustration({
        instruction: "Chloroplast diagram",
        description: "Chloroplast diagram",
        lesson_context: "Grade 7 Biology",
        targets: [],
        remaining: 0,
      }),
    /No AI images left/,
  );
});

test("PPTX export embeds uploaded and document-extracted data:image/png images with credits", async () => {
  const pdf = buildPdfWithImages([{ w: 64, h: 48, r: 25, g: 120, b: 70 }]);
  const [docImg] = await extractPdfImages(pdf, "lab-sheet.pdf");
  assert.ok(docImg);

  const loaded = await loadImage(docImg.url);
  assert.ok(loaded);
  assert.equal(loaded.w, 64);
  assert.equal(loaded.h, 48);

  const uploadedPick = uploadedImage(docImg.url, "Microscope slide", "Uploaded by teacher");
  const docPick = documentImagePick(docImg);

  const deck: EditorDeck = {
    id: "deck-img-test",
    title: "Image Options Deck",
    theme: "garden",
    slides: [
      withImage(
        {
          id: "s1",
          position: 0,
          locked: false,
          notes: "Explain the uploaded photo.",
          elements: textElements("Teacher Upload", ["Observe the green chloroplasts."]),
          citations: [],
          animations: [],
        },
        uploadedPick,
      ),
      withImage(
        {
          id: "s2",
          position: 1,
          locked: false,
          notes: "Reference the lab sheet figure.",
          elements: textElements("Document Figure", ["Taken from page 1 of the handout."]),
          citations: [],
          animations: [],
        },
        docPick,
      ),
    ],
  };

  const buffer = await deckToPptx(deck);
  const zip = await JSZip.loadAsync(buffer);
  const media = Object.keys(zip.files).filter((name) => name.startsWith("ppt/media/"));
  assert.ok(media.length >= 2, `Expected >=2 embedded media files, got ${media.length}`);
  const slide1Xml = await zip.file("ppt/slides/slide1.xml")!.async("string");
  const slide2Xml = await zip.file("ppt/slides/slide2.xml")!.async("string");
  assert.match(slide1Xml, /Uploaded by teacher/);
  assert.match(slide2Xml, /From lab-sheet\.pdf, page 1/);
});

test("slide_images migration allows upload and document source_kind with non-empty source_line", async (t) => {
  const migrationDir = new URL("../supabase/migrations/", import.meta.url);
  const names = (await readdir(migrationDir)).filter((n) => n.endsWith(".sql")).sort();
  const db = new PGlite({ extensions: { pgcrypto } });
  t.after(() => db.close());
  await db.exec(`
    create extension if not exists pgcrypto;
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin;
    create schema if not exists auth;
    create table auth.users (id uuid primary key, email text);
    create or replace function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create schema if not exists storage;
    create table storage.buckets (id text primary key, name text, public boolean);
    create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
    create or replace function storage.foldername(name text) returns text[] language sql immutable
      as $$ select string_to_array(name, '/') $$;
    grant usage on schema auth to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
    grant usage on schema storage to anon, authenticated;
    grant execute on function storage.foldername(text) to anon, authenticated;
  `);
  for (const name of names) {
    await db.exec(await readFile(new URL(name, migrationDir), "utf8"));
  }
  const userId = "11111111-1111-4111-8111-111111111111";
  await db.exec(`insert into auth.users (id, email) values ('${userId}', 'teacher@example.com');`);

  await db.exec("begin; set local role authenticated;");
  await db.query("select set_config('request.jwt.claim.sub', $1, true)", [userId]);
  await db.exec("select create_blank_plan('Cells', 1, 'deck')");
  const { id, deck_id } = (await db.query<{ id: string; deck_id: string }>("select id, deck_id from slides")).rows[0]!;

  for (const pic of [
    { sourceKind: "upload", sourceLine: "Uploaded by teacher" },
    { sourceKind: "document", sourceLine: "From cells.pdf, page 2" },
  ]) {
    const slide = {
      id,
      locked: false,
      marked: false,
      elements: [{ id: "title", kind: "title", text: "Cells", position: 0 }],
      image: {
        url: "data:image/png;base64,iVBORw0KGgo=",
        alt: "Cells",
        description: "Cells",
        sourceKind: pic.sourceKind,
        sourceLine: pic.sourceLine,
        license: null,
        creator: null,
        landingUrl: null,
      },
      citations: [],
      animations: [],
      notes: "",
    };
    await db.query("select save_editor_deck($1, $2::jsonb)", [deck_id, JSON.stringify([slide])]);
    const saved = (await db.query<{ source_kind: string; source_line: string }>("select source_kind, source_line from slide_images where slide_id = $1", [id])).rows[0]!;
    assert.equal(saved.source_kind, pic.sourceKind);
    assert.equal(saved.source_line, pic.sourceLine);
  }
  await db.exec("commit;");
});
