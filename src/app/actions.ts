"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { approveOutline, persistOutline, startOutline, writeDay } from "@/lib/generate";
import { createSection, deletePlan, getPlan, listSections, noteStage, setPlanSection, updateSlide } from "@/lib/data";
import { publicError, UserError } from "@/lib/errors";
import { normalizeSlide, type OutlineInput, type SlideInput } from "@/lib/forms";
import { parseTeachingField } from "@/lib/home";
import { isUuid } from "@/lib/ids";
import { ingestPlan } from "@/lib/sources/ingest";
import { SAMPLE_LESSON_TEXT, SAMPLE_LESSON_TITLE } from "@/lib/sources/sample-lesson";
import { sessionMessage, teacherContext } from "@/lib/teacher";

export type ActionResult<T extends object = object> = (T & { ok: true }) | { ok: false; error: string };

export async function createPlan(formData: FormData): Promise<ActionResult<{ planId: string }>> {
  const session = await teacherContext();
  if (!session.ok) return { ok: false, error: sessionMessage() };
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

function isNextRedirect(error: unknown): boolean {
  return typeof error === "object" && error !== null && "digest" in error && String((error as { digest: unknown }).digest).startsWith("NEXT_REDIRECT");
}

function applyTeachingField(formData: FormData): void {
  const teaching = String(formData.get("teaching") ?? "");
  if (!teaching.trim()) return;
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

export async function generateDay(planId: string, day: number, retry = false): Promise<ActionResult<{ pending: boolean }>> {
  const session = await teacherContext();
  if (!session.ok) return { ok: false, error: sessionMessage() };
  if (!isUuid(planId)) return { ok: false, error: "That plan was not found." };
  try {
    const result = await writeDay(session.teacher.id, planId, day, retry);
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
