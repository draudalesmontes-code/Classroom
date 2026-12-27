import type { EditorDeck, DeckThemeId } from "@/lib/editor/types";
import { formatWhen } from "@/lib/labels";

export type HomeDeck = {
  dayIndex: number;
  title: string;
  slideCount?: number;
  theme?: DeckThemeId;
  coverTitle?: string;
  coverSubtitle?: string;
};

export type HomePlan = {
  id: string;
  title: string;
  dayCount: number;
  status: string;
  updatedAt: string;
  sectionId: string | null;
  sourceCount: number;
  days: HomeDeck[];
};

export type HomeSection = { id: string; name: string };

export type SectionFilter = "all" | "unfiled" | (string & {});

export type DeckCoverMeta = {
  slideCount: number;
  theme?: DeckThemeId;
  coverTitle: string;
  coverSubtitle: string;
};

export function extractDeckCover(deck: EditorDeck): DeckCoverMeta {
  const first = deck.slides[0];
  const titleEl = first?.elements.find((el) => el.kind === "title");
  const bodyEl = first?.elements.find((el) => el.kind !== "title" && el.kind !== "image" && el.text.trim().length > 0);
  const coverTitle = titleEl?.text.trim() || deck.title.trim() || "Untitled deck";
  const coverSubtitle = bodyEl?.text.trim() || "";
  return {
    slideCount: deck.slides.length,
    theme: deck.theme,
    coverTitle,
    coverSubtitle,
  };
}

export function filterPlans(
  plans: HomePlan[],
  options: { sectionFilter: SectionFilter; query?: string },
): HomePlan[] {
  const { sectionFilter, query = "" } = options;
  const normalizedQuery = query.trim().toLowerCase();

  return plans.filter((plan) => {
    if (sectionFilter === "unfiled") {
      if (plan.sectionId !== null) return false;
    } else if (sectionFilter !== "all") {
      if (plan.sectionId !== sectionFilter) return false;
    }

    if (!normalizedQuery) return true;
    const planTitle = (plan.title || "Untitled plan").toLowerCase();
    if (planTitle.includes(normalizedQuery)) return true;
    return plan.days.some((day) => day.title.toLowerCase().includes(normalizedQuery));
  });
}

export function countBySection(
  plans: HomePlan[],
  sections: HomeSection[],
): { all: number; unfiled: number; bySection: Record<string, number> } {
  const bySection: Record<string, number> = {};
  for (const section of sections) {
    bySection[section.id] = 0;
  }
  let unfiled = 0;
  for (const plan of plans) {
    if (!plan.sectionId || !(plan.sectionId in bySection)) {
      unfiled += 1;
    } else {
      bySection[plan.sectionId] = (bySection[plan.sectionId] ?? 0) + 1;
    }
  }
  return { all: plans.length, unfiled, bySection };
}

export function totalSlides(plan: HomePlan): number {
  return plan.days.reduce((sum, day) => sum + (day.slideCount ?? 0), 0);
}

export function formatRelativeTime(value: string | Date, now: Date = new Date()): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const diffMs = now.getTime() - date.getTime();
  if (diffMs < 0) return formatWhen(date);
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 1) return "Just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays}d ago`;
  return formatWhen(date);
}

export const SECTION_DOT_PALETTE = [
  "#3F6244", // Garden green
  "#A8462A", // Terracotta
  "#B97724", // Warm ochre
  "#2E6F7E", // Slate teal
  "#7A4E6A", // Muted plum
  "#5A6F3B", // Moss
] as const;

export const STARTER_SECTION_SUGGESTIONS = ["Period 1", "Unit 1", "Science"] as const;

export function sectionDotColor(sectionId: string, fallbackIndex = 0): string {
  let hash = 0;
  for (let i = 0; i < sectionId.length; i++) {
    hash = (hash * 31 + sectionId.charCodeAt(i)) >>> 0;
  }
  const idx = sectionId ? hash % SECTION_DOT_PALETTE.length : Math.abs(fallbackIndex) % SECTION_DOT_PALETTE.length;
  return SECTION_DOT_PALETTE[idx]!;
}

export function recentPlans(plans: HomePlan[], limit = 4): HomePlan[] {
  return [...plans]
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .slice(0, limit);
}
