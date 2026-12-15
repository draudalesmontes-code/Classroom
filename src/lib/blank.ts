import { parseTeachingField } from "./home";
import { LIMITS } from "./limits";

export function blankPlanTitle(kind: "deck" | "week", teaching: string): string {
  const topic = parseTeachingField(teaching).title;
  if (kind === "deck") return topic || "Untitled deck";
  return topic;
}

export function blankDayTitles(dayCount: number): string[] {
  return Array.from({ length: dayCount }, (_, index) => `Day ${index + 1}`);
}

export function blankDestination(planId: string, kind: "deck" | "week"): string {
  return kind === "deck" ? `/plans/${planId}/days/1` : `/plans/${planId}`;
}

export function blankDayCount(value: unknown): number {
  const dayCount = Number(value);
  if (!Number.isInteger(dayCount) || dayCount < LIMITS.minDays || dayCount > LIMITS.maxDays) return 0;
  return dayCount;
}
