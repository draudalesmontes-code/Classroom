"use server";

import { revalidatePath } from "next/cache";
import { approveOutline, persistOutline, startOutline, writeDay } from "@/lib/generate";
import { deletePlan, getPlan, updateSlide } from "@/lib/data";
import { publicError, UserError } from "@/lib/errors";
import { normalizeSlide, type OutlineInput, type SlideInput } from "@/lib/forms";
import { isUuid } from "@/lib/ids";
import { ingestPlan } from "@/lib/sources/ingest";
import { sessionMessage, teacherContext } from "@/lib/teacher";

export type ActionResult<T extends object = object> = (T & { ok: true }) | { ok: false; error: string };

export async function createPlan(formData: FormData): Promise<ActionResult<{ planId: string }>> {
  const session = await teacherContext();
  if (!session.ok) return { ok: false, error: sessionMessage(session) };
  try {
    const planId = await ingestPlan(session.teacher.id, formData);
    revalidatePath("/");
    return { ok: true, planId };
  } catch (error) {
    return { ok: false, error: publicError(error) };
  }
}

export async function generateOutline(planId: string, retry = false): Promise<ActionResult<{ pending: boolean }>> {
  const session = await teacherContext();
  if (!session.ok) return { ok: false, error: sessionMessage(session) };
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
  if (!session.ok) return { ok: false, error: sessionMessage(session) };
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
  if (!session.ok) return { ok: false, error: sessionMessage(session) };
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
  if (!session.ok) return { ok: false, error: sessionMessage(session) };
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
  if (!session.ok) return { ok: false, error: sessionMessage(session) };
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
  if (!session.ok) return { ok: false, error: sessionMessage(session) };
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
