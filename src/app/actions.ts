"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { approveOutline, persistOutline, startOutline, writeDay } from "@/lib/generate";
import { blankDayCount, blankDestination, blankPlanTitle } from "@/lib/blank";
import {
  countPlans,
  createBlankPlan,
  createSection,
  deletePlan,
  getPlan,
  listSections,
  noteStage,
  removeStoredFiles,
  saveLessonContext,
  setPlanSection,
  storeContextFiles,
  updateSlide,
} from "@/lib/data";
import { publicError, UserError } from "@/lib/errors";
import { normalizeSlide, type OutlineInput, type SlideInput } from "@/lib/forms";
import { parseTeachingField } from "@/lib/home";
import { isUuid } from "@/lib/ids";
import { emptyLessonContext, isLessonContextEmpty, lessonContextFromForm, type LessonContext } from "@/lib/lesson-context";
import { LIMITS } from "@/lib/limits";
import { ingestPlan } from "@/lib/sources/ingest";
import { extractStyleSample, formatStyleSamplePrompt } from "@/lib/sources/style-sample";
import { SAMPLE_LESSON_TEXT, SAMPLE_LESSON_TITLE } from "@/lib/sources/sample-lesson";
import { sessionMessage, teacherContext } from "@/lib/teacher";

export type ActionResult<T extends object = object> = (T & { ok: true }) | { ok: false; error: string };

export async function createPlan(formData: FormData): Promise<ActionResult<{ planId: string }>> {
  const session = await teacherContext();
  if (!session.ok) return { ok: false, error: sessionMessage() };
  const context = lessonContextFromForm(formData, { prefix: "more" });
  if (!context.ok) return { ok: false, error: context.error };
  try {
    applyTeachingField(formData);
    const sectionId = String(formData.get("sectionId") ?? "").trim();
    if (sectionId) {
      if (!isUuid(sectionId)) return { ok: false, error: "That section was not found." };
      const sections = await listSections(session.teacher.id);
      if (!sections.some((section) => section.id === sectionId)) return { ok: false, error: "That section was not found." };
    }
    const planId = await ingestPlan(session.teacher.id, formData);
    await noteStage(session.teacher.id, planId, "sources", "done");
    if (sectionId) await setPlanSection(session.teacher.id, planId, sectionId);
    let finalContext = context.value;
    const rawStyle = formData.get("styleSample");
    if (
      rawStyle &&
      typeof rawStyle === "object" &&
      "arrayBuffer" in rawStyle &&
      (rawStyle as File).size > 0
    ) {
      const sampleStyle = await extractStyleSample(rawStyle as File);
      const teachingStyle = formatStyleSamplePrompt(sampleStyle);
      finalContext = { ...(finalContext ?? emptyLessonContext()), teachingStyle };
    }
    if (finalContext) {
      try {
        await saveLessonContext(session.teacher.id, planId, finalContext);
      } catch (error) {
        await deletePlan(session.teacher.id, planId);
        throw error;
      }
    }
    revalidatePath("/");
    return { ok: true, planId };
  } catch (error) {
    return { ok: false, error: publicError(error) };
  }
}

export async function createSectionAction(formData: FormData): Promise<void> {
  const session = await teacherContext();
  if (!session.ok) redirect("/login");
  let sectionId = "";
  try {
    const section = await createSection(session.teacher.id, String(formData.get("name") ?? ""));
    sectionId = section.id;
    revalidatePath("/");
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    redirect(`/?notice=${encodeURIComponent(publicError(error))}`);
  }
  redirect(`/?section=${sectionId}`);
}

export async function trySampleLesson(): Promise<void> {
  const session = await teacherContext();
  if (!session.ok) redirect("/login");
  const formData = new FormData();
  formData.set("title", SAMPLE_LESSON_TITLE);
  formData.set("days", "3");
  formData.set("files", new File([SAMPLE_LESSON_TEXT], "usgs-water-cycle.txt", { type: "text/plain" }));
  let planId = "";
  try {
    planId = await ingestPlan(session.teacher.id, formData);
    await noteStage(session.teacher.id, planId, "sources", "done");
    revalidatePath("/");
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    redirect(`/?notice=${encodeURIComponent(publicError(error))}`);
  }
  redirect(`/plans/${planId}`);
}

export async function buildBlank(formData: FormData): Promise<ActionResult<{ planId: string; href: string }>> {
  const session = await teacherContext();
  if (!session.ok) return { ok: false, error: sessionMessage() };
  const kind = formData.get("kind") === "week" ? "week" : "deck";
  const dayCount = kind === "deck" ? 1 : blankDayCount(formData.get("days"));
  if (!dayCount) return { ok: false, error: "Choose between 1 and 5 days." };
  const skip = formData.get("skip") === "1";
  const files = skip ? [] : attachedFiles(formData, "contextFiles");
  const fileError = contextFileError(files);
  if (fileError) return { ok: false, error: fileError };
  let context: LessonContext | null = null;
  if (!skip) {
    const parsed = lessonContextFromForm(formData, { dayCount: kind === "week" ? dayCount : null });
    if (!parsed.ok) return { ok: false, error: parsed.error };
    context = parsed.value;
  }
  try {
    const sectionId = String(formData.get("sectionId") ?? "").trim();
    if (sectionId) {
      if (!isUuid(sectionId)) return { ok: false, error: "That section was not found." };
      const sections = await listSections(session.teacher.id);
      if (!sections.some((section) => section.id === sectionId)) return { ok: false, error: "That section was not found." };
    }
    if ((await countPlans(session.teacher.id)) >= LIMITS.maxPlans) {
      return { ok: false, error: "This shelf already has 40 plans. Remove one from the home screen before adding another." };
    }
    const teaching = String(formData.get("teaching") ?? "");
    const planId = await createBlankPlan(session.teacher.id, context?.topic ?? blankPlanTitle(kind, teaching), dayCount, kind);
    const uploaded: string[] = [];
    try {
      if (sectionId) await setPlanSection(session.teacher.id, planId, sectionId);
      if (files.length > 0) {
        const stored = await storeContextFiles(session.teacher.id, planId, files);
        uploaded.push(...stored.map((file) => file.storagePath));
        const withFiles = { ...(context ?? emptyLessonContext()), sourceFiles: stored };
        context = isLessonContextEmpty(withFiles) ? null : withFiles;
      }
      if (context) await saveLessonContext(session.teacher.id, planId, context);
    } catch (error) {
      if (uploaded.length > 0) await removeStoredFiles(session.teacher.id, uploaded);
      await deletePlan(session.teacher.id, planId);
      throw error;
    }
    revalidatePath("/");
    return { ok: true, planId, href: blankDestination(planId, kind) };
  } catch (error) {
    return { ok: false, error: publicError(error) };
  }
}

function attachedFiles(formData: FormData, name: string): File[] {
  return formData.getAll(name).filter((item): item is File => item instanceof File && item.size > 0 && item.name.trim() !== "");
}

function contextFileError(files: File[]): string | null {
  if (files.length > LIMITS.maxFiles) return "Attach up to 2 files.";
  for (const file of files) {
    if (file.size > LIMITS.maxFileBytes) return `${file.name} is larger than 8 MB.`;
    const lower = file.name.toLowerCase();
    const allowed = lower.endsWith(".pdf") || lower.endsWith(".txt") || file.type === "application/pdf" || file.type === "text/plain";
    if (!allowed) return "Attach a PDF or a text file.";
  }
  return null;
}

function isNextRedirect(error: unknown): boolean {
  return typeof error === "object" && error !== null && "digest" in error && String((error as { digest: unknown }).digest).startsWith("NEXT_REDIRECT");
}

function applyTeachingField(formData: FormData): void {
  const teaching = String(formData.get("teaching") ?? "").trim();
  if (!teaching) return;
  formData.set("teaching", teaching);
  const parsed = parseTeachingField(teaching);
  if (parsed.urls.length > 3) throw new UserError("Paste up to 3 links.");
  if (!String(formData.get("title") ?? "").trim() && parsed.title) formData.set("title", parsed.title);
  parsed.urls.forEach((url, index) => {
    if (!String(formData.get(`url${index + 1}`) ?? "").trim()) formData.set(`url${index + 1}`, url);
  });
}

export async function generateOutline(planId: string, retry = false): Promise<ActionResult<{ pending: boolean }>> {
  const session = await teacherContext();
  if (!session.ok) return { ok: false, error: sessionMessage() };
  if (!isUuid(planId)) return { ok: false, error: "That plan was not found." };
  try {
    const result = await startOutline(session.teacher.id, planId, retry);
    if (!result.pending) revalidatePath(`/plans/${planId}`);
    return { ok: true, pending: result.pending };
  } catch (error) {
    revalidatePath(`/plans/${planId}`);
    return { ok: false, error: publicError(error) };
  }
}

export async function saveOutlineAction(planId: string, input: OutlineInput): Promise<ActionResult> {
  const session = await teacherContext();
  if (!session.ok) return { ok: false, error: sessionMessage() };
  if (!isUuid(planId)) return { ok: false, error: "That plan was not found." };
  try {
    await persistOutline(session.teacher.id, planId, input);
    revalidatePath(`/plans/${planId}`);
    revalidatePath("/");
    return { ok: true };
  } catch (error) {
    return { ok: false, error: publicError(error) };
  }
}

export async function approveOutlineAction(planId: string, input: OutlineInput): Promise<ActionResult> {
  const session = await teacherContext();
  if (!session.ok) return { ok: false, error: sessionMessage() };
  if (!isUuid(planId)) return { ok: false, error: "That plan was not found." };
  try {
    await approveOutline(session.teacher.id, planId, input);
    revalidatePath(`/plans/${planId}`);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: publicError(error) };
  }
}

export async function generateDay(planId: string, day: number, retry = false, slideCount?: number): Promise<ActionResult<{ pending: boolean }>> {
  const session = await teacherContext();
  if (!session.ok) return { ok: false, error: sessionMessage() };
  if (!isUuid(planId)) return { ok: false, error: "That plan was not found." };
  try {
    const result = await writeDay(session.teacher.id, planId, day, retry, slideCount);
    if (!result.pending) {
      revalidatePath(`/plans/${planId}`);
      revalidatePath(`/plans/${planId}/days/${day}`);
      revalidatePath("/");
    }
    return { ok: true, pending: result.pending };
  } catch (error) {
    revalidatePath(`/plans/${planId}`);
    return { ok: false, error: publicError(error) };
  }
}

export async function saveSlide(planId: string, slideId: string, input: SlideInput): Promise<ActionResult> {
  const session = await teacherContext();
  if (!session.ok) return { ok: false, error: sessionMessage() };
  if (!isUuid(planId) || !isUuid(slideId)) return { ok: false, error: "That slide was not found." };
  const normalized = normalizeSlide(input);
  if (!normalized.ok) return { ok: false, error: normalized.error };
  try {
    const plan = await getPlan(session.teacher.id, planId);
    if (!plan) throw new UserError("That plan was not found.");
    await updateSlide(session.teacher.id, planId, slideId, normalized.value);
    revalidatePath(`/plans/${planId}`);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: publicError(error) };
  }
}

export async function removePlan(planId: string): Promise<ActionResult> {
  const session = await teacherContext();
  if (!session.ok) return { ok: false, error: sessionMessage() };
  if (!isUuid(planId)) return { ok: false, error: "That plan was not found." };
  try {
    const removed = await deletePlan(session.teacher.id, planId);
    if (!removed) return { ok: false, error: "That plan was not found." };
    revalidatePath("/");
    return { ok: true };
  } catch (error) {
    return { ok: false, error: publicError(error) };
  }
}

export async function movePlanSection(planId: string, sectionId: string | null): Promise<ActionResult> {
  const session = await teacherContext();
  if (!session.ok) return { ok: false, error: sessionMessage() };
  if (!isUuid(planId)) return { ok: false, error: "That plan was not found." };
  if (sectionId !== null && !isUuid(sectionId)) return { ok: false, error: "That section was not found." };
  try {
    if (sectionId !== null) {
      const sections = await listSections(session.teacher.id);
      if (!sections.some((section) => section.id === sectionId)) {
        return { ok: false, error: "That section was not found." };
      }
    }
    await setPlanSection(session.teacher.id, planId, sectionId);
    revalidatePath("/");
    return { ok: true };
  } catch (error) {
    return { ok: false, error: publicError(error) };
  }
}

export async function createSectionClient(name: string): Promise<ActionResult<{ section: { id: string; name: string } }>> {
  const session = await teacherContext();
  if (!session.ok) return { ok: false, error: sessionMessage() };
  try {
    const section = await createSection(session.teacher.id, name);
    revalidatePath("/");
    return { ok: true, section: { id: section.id, name: section.name } };
  } catch (error) {
    return { ok: false, error: publicError(error) };
  }
}
