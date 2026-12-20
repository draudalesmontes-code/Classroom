import type { DemoPlan } from "@/app/demo/mvp/actions";
import { extractDeckCover, type HomePlan } from "@/lib/dashboard";
import type { EditorDeck } from "@/lib/editor/types";

export const DEMO_STORAGE_KEY = "homeroom:demo:v1";
const MAX_SECTIONS = 30;
const MAX_SECTION_NAME = 80;

export type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export type DemoSection = {
  id: string;
  name: string;
  createdAt: string;
};

export type StoredDemoPlan = {
  id: string;
  title: string;
  dayCount: number;
  status: "outline" | "ready";
  sectionId: string | null;
  createdAt: string;
  updatedAt: string;
  plan: DemoPlan;
  decks: EditorDeck[];
};

export type DemoWorkspace = {
  version: 1;
  plans: StoredDemoPlan[];
  sections: DemoSection[];
};

export function emptyWorkspace(): DemoWorkspace {
  return { version: 1, plans: [], sections: [] };
}

function browserStorage(): StorageLike | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function createDemoId(prefix = "demo"): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function loadDemoWorkspace(storage: StorageLike | null = browserStorage()): DemoWorkspace {
  if (!storage) return emptyWorkspace();
  try {
    const raw = storage.getItem(DEMO_STORAGE_KEY);
    if (!raw) return emptyWorkspace();
    const parsed = JSON.parse(raw) as Partial<DemoWorkspace> | null;
    if (!parsed || typeof parsed !== "object") return emptyWorkspace();
    const sections = Array.isArray(parsed.sections)
      ? parsed.sections.filter(
          (item): item is DemoSection =>
            Boolean(item && typeof item.id === "string" && typeof item.name === "string"),
        )
      : [];
    const sectionIds = new Set(sections.map((s) => s.id));
    const plans = Array.isArray(parsed.plans)
      ? parsed.plans
          .filter(
            (item): item is StoredDemoPlan =>
              Boolean(item && typeof item.id === "string" && item.plan && Array.isArray(item.decks)),
          )
          .map((item) => ({
            ...item,
            sectionId: item.sectionId && sectionIds.has(item.sectionId) ? item.sectionId : null,
          }))
      : [];
    plans.sort((a, b) => Date.parse(b.updatedAt || "0") - Date.parse(a.updatedAt || "0"));
    return { version: 1, plans, sections };
  } catch {
    return emptyWorkspace();
  }
}

function trimHeavyData(workspace: DemoWorkspace): DemoWorkspace {
  return {
    ...workspace,
    plans: workspace.plans.map((entry, index) => {
      if (index === 0) return entry;
      return {
        ...entry,
        plan: {
          ...entry.plan,
          chunks: entry.plan.chunks.slice(0, 12),
          documentImages: [],
        },
      };
    }),
  };
}

export function saveDemoWorkspace(
  workspace: DemoWorkspace,
  storage: StorageLike | null = browserStorage(),
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(DEMO_STORAGE_KEY, JSON.stringify(workspace));
    return true;
  } catch {
    try {
      const trimmed = trimHeavyData(workspace);
      storage.setItem(DEMO_STORAGE_KEY, JSON.stringify(trimmed));
      return true;
    } catch {
      return false;
    }
  }
}

export function createStoredDemoPlan(input: {
  plan: DemoPlan;
  decks?: EditorDeck[];
  sectionId?: string | null;
  id?: string;
  now?: string;
}): StoredDemoPlan {
  const timestamp = input.now ?? new Date().toISOString();
  const decks = input.decks ?? [];
  const title = input.plan.outline.title.trim() || input.plan.context.topic?.trim() || "Untitled deck";
  return {
    id: input.id ?? createDemoId("plan"),
    title,
    dayCount: Math.max(1, input.plan.outline.days.length),
    status: decks.length > 0 ? "ready" : "outline",
    sectionId: input.sectionId ?? null,
    createdAt: timestamp,
    updatedAt: timestamp,
    plan: input.plan,
    decks,
  };
}

export function upsertDemoPlan(workspace: DemoWorkspace, stored: StoredDemoPlan): DemoWorkspace {
  const others = workspace.plans.filter((item) => item.id !== stored.id);
  const plans = [stored, ...others].sort(
    (a, b) => Date.parse(b.updatedAt || "0") - Date.parse(a.updatedAt || "0"),
  );
  return { ...workspace, plans };
}

export function updateDemoPlanDeck(
  workspace: DemoWorkspace,
  planId: string,
  deck: EditorDeck,
  now: string = new Date().toISOString(),
): DemoWorkspace {
  const target = workspace.plans.find((item) => item.id === planId);
  if (!target) return workspace;
  const exists = target.decks.some((item) => item.id === deck.id);
  const decks = exists
    ? target.decks.map((item) => (item.id === deck.id ? deck : item))
    : [...target.decks, deck];
  const updatedTitle =
    target.dayCount === 1 && deck.title.trim() ? deck.title.trim() : target.title;
  const updated: StoredDemoPlan = {
    ...target,
    title: updatedTitle,
    status: decks.length > 0 ? "ready" : target.status,
    updatedAt: now,
    decks,
  };
  return upsertDemoPlan(workspace, updated);
}

export function deleteDemoPlan(workspace: DemoWorkspace, planId: string): DemoWorkspace {
  return {
    ...workspace,
    plans: workspace.plans.filter((item) => item.id !== planId),
  };
}

export function moveDemoPlanToSection(
  workspace: DemoWorkspace,
  planId: string,
  sectionId: string | null,
): DemoWorkspace {
  if (sectionId !== null && !workspace.sections.some((section) => section.id === sectionId)) {
    return workspace;
  }
  return {
    ...workspace,
    plans: workspace.plans.map((item) =>
      item.id === planId ? { ...item, sectionId } : item,
    ),
  };
}

export function createDemoSection(
  workspace: DemoWorkspace,
  rawName: string,
  now: string = new Date().toISOString(),
): { ok: true; workspace: DemoWorkspace; section: DemoSection } | { ok: false; error: string } {
  const name = rawName.trim().slice(0, MAX_SECTION_NAME);
  if (!name) return { ok: false, error: "Enter a section name." };
  if (workspace.sections.length >= MAX_SECTIONS) {
    return { ok: false, error: "30 sections is the limit." };
  }
  const existing = workspace.sections.find((s) => s.name.toLowerCase() === name.toLowerCase());
  if (existing) {
    return { ok: true, workspace, section: existing };
  }
  const section: DemoSection = {
    id: createDemoId("sec"),
    name,
    createdAt: now,
  };
  return {
    ok: true,
    section,
    workspace: {
      ...workspace,
      sections: [...workspace.sections, section],
    },
  };
}

export function demoPlanToHomePlan(stored: StoredDemoPlan): HomePlan {
  const days = stored.decks.map((deck, index) => {
    const cover = extractDeckCover(deck);
    return {
      dayIndex: index + 1,
      title: deck.title || stored.plan.outline.days[index]?.title || `Day ${index + 1}`,
      slideCount: cover.slideCount,
      theme: cover.theme,
      coverTitle: cover.coverTitle,
      coverSubtitle: cover.coverSubtitle,
    };
  });
  return {
    id: stored.id,
    title: stored.title || stored.plan.outline.title || "Untitled deck",
    dayCount: Math.max(1, stored.dayCount),
    status: stored.status,
    updatedAt: stored.updatedAt,
    sectionId: stored.sectionId,
    sourceCount: stored.plan.contextSources.length || stored.plan.sources.length,
    days,
  };
}
