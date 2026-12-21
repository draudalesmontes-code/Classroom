"use server";

import { teacherContext, sessionMessage } from "@/lib/teacher";
import { addPlanSource, deletePlanSource, getPlan, listChunks, listOutline, listSources, saveLessonContext, storeSourceFile, removeStoredFiles, loadEditorDeck, loadLessonContext, loadPlanDocumentImages, saveEditorDeck, logUsage, monthlyImageAllowance } from "@/lib/data";
import { UserError } from "@/lib/errors";
import { CodexLessonProvider } from "@/lib/ai/codex-local";
import { aiStatus, getLessonProvider } from "@/lib/ai";
import { MockEditor } from "@/lib/ai/mock-editor";
import { editorRequest } from "@/lib/ai/editor-request";
import { assertBudget } from "@/lib/generate";
import { emptyLessonContext } from "@/lib/lesson-context";
import type { DocumentImage, EditorDeck, Selection } from "@/lib/editor/types";
import { LIMITS } from "@/lib/limits";
import { gatherFile, gatherUrl, safeFilename } from "@/lib/sources/gather";
import { cleanNotes, MAX_CONTEXT_SOURCES, type ContextSource, type DeckOutline, type RegeneratedSlide } from "@/lib/editor/context-files";
import { regenerateUnlocked } from "@/lib/regenerate-deck";
import { isPrompt } from "@/lib/ai/types";
import { getServices } from "@/lib/container";
import { err, type AppError, type Result } from "@/lib/domain/result";
import { AI_RATE_LIMIT } from "@/lib/domain/rate-limiter";
import { validateUploadedFile } from "@/lib/domain/upload-validation";
import type { SaveDeckOutcome } from "@/lib/ports/deck-repository";
import { extractPdfImages } from "@/lib/sources/pdf-images";
import { MONTHLY_IMAGES } from "@/lib/editor/images";

export type Route = { planId: string; day: number };
export type Operation = "regen" | "animate" | "search" | "illustrate" | "chat" | "generate";

async function owner() {
  const session = await teacherContext();
  if (!session.ok) throw new UserError(sessionMessage());
  return session.teacher.id;
}

export async function persistDeck(
  deck: EditorDeck,
  expectedVersion: number,
  mutationId?: string,
): Promise<Result<SaveDeckOutcome, AppError>> {
  const session = await teacherContext();
  if (!session.ok) return err("UNAUTHORIZED", sessionMessage());
  return getServices().autosave.saveDeck({
    userId: session.teacher.id,
    deck,
    expectedVersion,
    mutationId,
  });
}

export async function persist(deck: EditorDeck): Promise<Result<boolean, AppError>> {
  const session = await teacherContext();
  if (!session.ok) return err("UNAUTHORIZED", sessionMessage());
  try {
    await saveEditorDeck(session.teacher.id, deck);
    return { ok: true, value: true };
  } catch (error) {
    return err(
      "INTERNAL_ERROR",
      error instanceof UserError ? error.message : "Could not save deck changes.",
    );
  }
}

export async function ask(
  operation: Operation,
  source: Route | { demo: EditorDeck; left: number },
  current: string,
  selection: Selection,
  instruction: string,
) {
  try {
    const demo = "demo" in source;
    if (demo && process.env.NODE_ENV === "production" && process.env.HOMEROOM_DEMO !== "1")
      throw new UserError("Demo unavailable.");
    const uid = demo ? "" : await owner();
    const deck = demo ? source.demo : await loadEditorDeck(uid, source.planId, source.day);
    if (!deck) throw new UserError("Please reopen the deck.");
    const context = demo
      ? { ...emptyLessonContext(), topic: deck.title }
      : await loadLessonContext(uid, source.planId);
    const input = editorRequest(deck, selection, current, context, instruction.slice(0, 2000));
    if (!demo) {
      const rate = await getServices().quota.checkRateLimit(uid, AI_RATE_LIMIT);
      if (!rate.ok) throw new UserError(rate.error.message);
      await assertBudget(uid);
    }
    // Demos always run locally, even when a development key is configured.
    const provider = demo
      ? aiStatus().mode === "codex-local" ? new CodexLessonProvider() : new MockEditor()
      : getLessonProvider((event) => logUsage(uid, source.planId, event));
    switch (operation) {
      case "search":
        // Reserve paid generation for an explicit illustration request.
        return {
          picks: (await provider.findImages({ ...input, description: instruction, remaining: 0 })).slice(0, 3),
        };
      case "illustrate": {
        const remaining = demo ? Math.min(MONTHLY_IMAGES, source.left) : (await monthlyImageAllowance(uid)).left;
        if (demo) {
          return {
            image: await provider.generateIllustration({ ...input, description: instruction, remaining }),
            left: remaining - 1,
          };
        }
        const services = getServices();
        const quotaRes = await services.quota.runWithQuota({
          userId: uid,
          kind: "image",
          estimatedAmount: 1,
          idempotencyKey: `illustrate:${deck.id}:${crypto.randomUUID()}`,
          rateLimitPolicy: null, // Already checked above
          execute: async () => {
            const generated = await provider.generateIllustration({ ...input, description: instruction, remaining });
            if (generated.url.startsWith("data:image/png;base64,")) {
              const stored = await services.assets.storeAiIllustration({
                userId: uid,
                deckId: deck.id,
                base64Png: generated.url,
                description: instruction,
              });
              if (stored.ok) {
                return { value: { ...generated, url: stored.value.url }, actualAmount: 1 };
              }
            }
            return { value: generated, actualAmount: 1 };
          },
        });
        if (!quotaRes.ok) throw new UserError(quotaRes.error.message);
        return { image: quotaRes.value, left: Math.max(0, remaining - 1) };
      }
      case "animate":
        return { animations: await provider.suggestAnimations(input) };
      case "chat":
      case "generate": {
        const request = {
          ...input,
          deckTitle: deck.title,
          outline: deck.slides
            .filter((s) => !s.locked)
            .map((s) => ({
              slide: s.position + 1,
              text: s.elements.filter((e) => e.kind !== "image").map((e) => e.text),
            })),
        };
        if (operation === "chat") return { proposal: await provider.chatEdit(request) };
        return {
          proposal: {
            kind: "add_slide" as const,
            afterPosition: input.targets.at(-1)!.position,
            slide: await provider.generateSlide(request),
          },
        };
      }
      case "regen": {
        const method =
          selection.kind === "text"
            ? "regenerateText"
            : selection.kind === "elements"
              ? "regenerateElements"
              : "regenerateSlides";
        return { proposal: { kind: "edit" as const, targets: await provider[method](input) } };
      }
      default:
        throw new UserError("Choose an editor action.");
    }
  } catch (error) {
    return {
      error:
        error instanceof UserError
          ? error.message
          : "That didn’t work. Please try again. Your slides are unchanged.",
    };
  }
}

export async function loadDocumentImages(planId: string): Promise<{ images: DocumentImage[]; error?: string }> {
  try {
    const uid = await owner();
    const images = await loadPlanDocumentImages(uid, planId);
    return { images };
  } catch (error) {
    return {
      images: [],
      error: error instanceof UserError ? error.message : "Could not load images from your attached documents.",
    };
  }
}

export async function extractDocumentImagesFromFile(
  formData: FormData,
  isDemo = false,
): Promise<{ images: DocumentImage[]; error?: string }> {
  try {
    if (isDemo && process.env.NODE_ENV === "production" && process.env.HOMEROOM_DEMO !== "1") {
      throw new UserError("Demo unavailable.");
    }
    if (!isDemo) await owner();
    const file = formData.get("file");
    if (!file || typeof file !== "object" || !("arrayBuffer" in file)) {
      throw new UserError("Choose a PDF file to extract images from.");
    }
    const pdfFile = file as File;
    if (pdfFile.size <= 0) throw new UserError("That PDF file is empty.");
    if (pdfFile.size > LIMITS.maxFileBytes) {
      throw new UserError(`${safeFilename(pdfFile.name)} is larger than 8 MB.`);
    }
    const filename = safeFilename(pdfFile.name);
    const bytes = new Uint8Array(await pdfFile.arrayBuffer());
    const validatedPdf = await validateUploadedFile({
      bytes,
      filename,
      claimedMime: pdfFile.type,
      allowed: ["pdf"],
      maxBytes: LIMITS.maxFileBytes,
    });
    if (!validatedPdf.ok) throw new UserError(validatedPdf.error.message);
    const images = await extractPdfImages(bytes, filename);
    if (!images.length) {
      return {
        images: [],
        error: `No embedded images were found in ${filename}. You can upload a screenshot or image file in the Upload tab.`,
      };
    }
    return { images };
  } catch (error) {
    return {
      images: [],
      error: error instanceof UserError ? error.message : "Could not read images from that PDF.",
    };
  }
}

type ActionResult<T> = { ok: true; value: T } | { ok: false; error: string };

function actionError(error: unknown, fallback: string): { ok: false; error: string } {
  if (error instanceof UserError) return { ok: false, error: error.message };
  console.error("[context]", error instanceof Error ? error.message.slice(0, 200) : "failed");
  return { ok: false, error: fallback };
}

function asContextSource(row: { id: string; kind: ContextSource["kind"]; title: string; url: string | null; filename: string | null }): ContextSource {
  return { id: row.id, kind: row.kind, title: row.title, url: row.url, filename: row.filename };
}

export async function loadContextFiles(route: Route): Promise<ActionResult<{ sources: ContextSource[]; notes: string }>> {
  try {
    const uid = await owner();
    const [sources, context] = await Promise.all([listSources(uid, route.planId), loadLessonContext(uid, route.planId)]);
    return {
      ok: true,
      value: { sources: sources.filter((s) => s.title !== "Teacher prompt").map(asContextSource), notes: context?.priorKnowledge ?? "" },
    };
  } catch (error) {
    return actionError(error, "Couldn't load the lesson files.");
  }
}

export async function addContextSourceAction(
  route: Route,
  form: FormData,
): Promise<ActionResult<{ source: ContextSource; documentImages: DocumentImage[] }>> {
  try {
    const uid = await owner();
    const existing = await listSources(uid, route.planId);
    if (existing.length >= MAX_CONTEXT_SOURCES) throw new UserError(`Attach up to ${MAX_CONTEXT_SOURCES} files and links. Remove one first.`);
    const file = form.get("file");
    const url = String(form.get("url") ?? "").trim();
    const upload = file && typeof file === "object" && "arrayBuffer" in file && (file as File).size > 0 ? (file as File) : null;
    if (!upload && !/^https:\/\//i.test(url)) throw new UserError("Choose a PDF or .txt file, or paste an https:// link.");
    const gathered = upload ? await gatherFile(upload) : await gatherUrl(url);
    if (existing.some((s) => (gathered.url && s.url === gathered.url) || (gathered.filename && s.filename === gathered.filename))) {
      throw new UserError(`${gathered.filename ?? gathered.title} is already attached.`);
    }
    let storagePath: string | null = null;
    let documentImages: DocumentImage[] = [];
    if (gathered.kind === "pdf" && gathered.bytes && gathered.filename) {
      storagePath = await storeSourceFile(uid, route.planId, gathered.filename, gathered.bytes, "application/pdf");
      try {
        documentImages = await extractPdfImages(gathered.bytes, gathered.filename);
      } catch {
        documentImages = [];
      }
    }
    try {
      const source = await addPlanSource(uid, route.planId, { ...gathered, storagePath, chunks: gathered.chunks.slice(0, LIMITS.maxChunks) });
      return { ok: true, value: { source: asContextSource(source), documentImages } };
    } catch (error) {
      if (storagePath) await removeStoredFiles(uid, [storagePath]);
      throw error;
    }
  } catch (error) {
    return actionError(error, "Couldn't add that source.");
  }
}

export async function removeContextSourceAction(route: Route, sourceId: string): Promise<ActionResult<null>> {
  try {
    const uid = await owner();
    const path = await deletePlanSource(uid, route.planId, sourceId);
    if (path) await removeStoredFiles(uid, [path]);
    return { ok: true, value: null };
  } catch (error) {
    return actionError(error, "Couldn't remove that source.");
  }
}

export async function saveContextNotes(route: Route, notes: string): Promise<ActionResult<null>> {
  try {
    const uid = await owner();
    const context = (await loadLessonContext(uid, route.planId)) ?? emptyLessonContext();
    const next = { ...context, priorKnowledge: cleanNotes(notes) || null };
    if (next.priorKnowledge !== context.priorKnowledge) {
      try {
        await saveLessonContext(uid, route.planId, next);
      } catch (error) {
        // An entirely empty context has nothing to store; clearing notes on it is a no-op.
        if (next.priorKnowledge) throw error;
      }
    }
    return { ok: true, value: null };
  } catch (error) {
    return actionError(error, "Couldn't save the context notes.");
  }
}

export async function regenerateDay(route: Route, outline: DeckOutline, notes: string): Promise<ActionResult<RegeneratedSlide[]>> {
  try {
    const uid = await owner();
    const [plan, chunks, days, lessonContext] = await Promise.all([
      getPlan(uid, route.planId),
      listChunks(uid, route.planId),
      listOutline(uid, route.planId),
      loadLessonContext(uid, route.planId),
    ]);
    if (!plan) throw new UserError("That plan was not found.");
    await assertBudget(uid);
    const day = days.find((item) => item.dayIndex === route.day);
    const provider = getLessonProvider((event) => logUsage(uid, route.planId, event));
    const prompt = chunks.filter(isPrompt).map((chunk) => chunk.text).join("\n").slice(0, 4000);
    const slides = await regenerateUnlocked(provider, {
      outline,
      notes,
      chunks: chunks.filter((chunk) => !isPrompt(chunk)),
      lessonContext,
      planTitle: plan.title,
      teacherPrompt: prompt || undefined,
      dayIndex: route.day,
      dayCount: plan.dayCount,
      day: day ? { title: day.title, objectives: day.objectives, points: day.points.map((point) => point.text) } : null,
      otherDayTitles: days.filter((item) => item.dayIndex !== route.day).map((item) => item.title),
    });
    return { ok: true, value: slides };
  } catch (error) {
    return actionError(error, "Couldn't regenerate those slides. Try again.");
  }
}
