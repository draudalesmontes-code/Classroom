"use server";

import { teacherContext, sessionMessage } from "@/lib/teacher";
import { loadEditorDeck, loadLessonContext, loadPlanDocumentImages, saveEditorDeck, logUsage, monthlyImageAllowance } from "@/lib/data";
import { UserError } from "@/lib/errors";
import { CodexLessonProvider } from "@/lib/ai/codex-local";
import { aiStatus, getLessonProvider } from "@/lib/ai";
import { MockEditor } from "@/lib/ai/mock-editor";
import { editorRequest } from "@/lib/ai/editor-request";
import { assertBudget } from "@/lib/generate";
import { emptyLessonContext } from "@/lib/lesson-context";
import type { DocumentImage, EditorDeck, Selection } from "@/lib/editor/types";
import { LIMITS } from "@/lib/limits";
import { safeFilename } from "@/lib/sources/gather";
import { looksLikePdf } from "@/lib/sources/pdf";
import { extractPdfImages } from "@/lib/sources/pdf-images";
import { MONTHLY_IMAGES } from "@/lib/editor/images";

export type Route = { planId: string; day: number };
export type Operation = "regen" | "animate" | "search" | "illustrate" | "chat" | "generate";

async function owner() {
  const session = await teacherContext();
  if (!session.ok) throw new UserError(sessionMessage());
  return session.teacher.id;
}

export async function persist(deck: EditorDeck) {
  try {
    await saveEditorDeck(await owner(), deck);
    return true;
  } catch {
    return false;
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
    if (!demo) await assertBudget(uid);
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
        return {
          image: await provider.generateIllustration({ ...input, description: instruction, remaining }),
          left: remaining - 1,
        };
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
    const isPdf = looksLikePdf(bytes) || filename.toLowerCase().endsWith(".pdf") || pdfFile.type === "application/pdf";
    if (!isPdf) throw new UserError("Choose a PDF file to pull images from.");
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
