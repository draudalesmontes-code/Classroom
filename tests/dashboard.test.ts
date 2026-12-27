import assert from "node:assert/strict";
import test from "node:test";
import type { DemoPlan } from "../src/app/demo/mvp/actions";
import {
  countBySection,
  extractDeckCover,
  filterPlans,
  formatRelativeTime,
  recentPlans,
  SECTION_DOT_PALETTE,
  sectionDotColor,
  STARTER_SECTION_SUGGESTIONS,
  totalSlides,
  type HomePlan,
} from "../src/lib/dashboard";
import {
  createDemoSection,
  createStoredDemoPlan,
  deleteDemoPlan,
  demoPlanToHomePlan,
  DEMO_STORAGE_KEY,
  emptyWorkspace,
  loadDemoWorkspace,
  moveDemoPlanToSection,
  saveDemoWorkspace,
  updateDemoPlanDeck,
  upsertDemoPlan,
  type StorageLike,
} from "../src/lib/demo-storage";
import { textElements, type EditorDeck } from "../src/lib/editor/types";

function makeMemoryStorage(): StorageLike & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

function sampleDemoPlan(title: string, dayTitles: string[]): DemoPlan {
  return {
    context: {
      topic: title,
      dayCount: dayTitles.length,
      grade: "6th grade",
      subject: "Science",
      minutes: 45,
      priorKnowledge: null,
      tone: null,
      policy: "standard",
      teachingStyle: null,
      sourceFiles: [],
    },
    outline: {
      title,
      days: dayTitles.map((dayTitle) => ({
        title: dayTitle,
        objectives: "Students can explain the core concept.",
        points: ["Key idea A", "Key idea B"],
      })),
    },
    sources: ["Teacher prompt"],
    chunks: [],
    documentImages: [],
    contextSources: [],
  };
}

function sampleDeck(id: string, title: string, theme: EditorDeck["theme"], slideCount = 3): EditorDeck {
  return {
    id,
    title,
    theme,
    slides: Array.from({ length: slideCount }, (_, idx) => ({
      id: `${id}-s${idx}`,
      position: idx,
      locked: false,
      animations: [],
      notes: "Speaker note",
      citations: [],
      elements: textElements(
        idx === 0 ? `${title} Cover` : `Slide ${idx + 1}`,
        idx === 0 ? ["Core learning goal for today", "Warmup question"] : ["Point 1"],
      ),
    })),
  };
}

test("demo-storage persists, updates, moves, and deletes plans and sections", () => {
  const storage = makeMemoryStorage();
  assert.deepEqual(loadDemoWorkspace(storage), emptyWorkspace());
  assert.deepEqual(loadDemoWorkspace(null), emptyWorkspace());

  let ws = emptyWorkspace();
  const secRes = createDemoSection(ws, "Period 1 Biology", "2026-12-20T10:00:00.000Z");
  assert.equal(secRes.ok, true);
  if (!secRes.ok) return;
  ws = secRes.workspace;
  const bioSection = secRes.section;

  const emptySec = createDemoSection(ws, "   ");
  assert.equal(emptySec.ok, false);

  const plan = createStoredDemoPlan({
    id: "plan-1",
    plan: sampleDemoPlan("Cell Structure", ["Cell Structure"]),
    decks: [sampleDeck("day-0", "Cell Structure", "science-lab", 8)],
    sectionId: bioSection.id,
    now: "2026-12-20T10:05:00.000Z",
  });
  ws = upsertDemoPlan(ws, plan);
  assert.equal(saveDemoWorkspace(ws, storage), true);

  const reloaded = loadDemoWorkspace(storage);
  assert.equal(reloaded.sections.length, 1);
  assert.equal(reloaded.plans.length, 1);
  assert.equal(reloaded.plans[0]?.sectionId, bioSection.id);

  // Update deck edits & title
  const editedDeck: EditorDeck = {
    ...plan.decks[0]!,
    title: "Cell Structure & Organelles",
    theme: "ocean",
  };
  ws = updateDemoPlanDeck(reloaded, "plan-1", editedDeck, "2026-12-20T11:00:00.000Z");
  assert.equal(ws.plans[0]?.title, "Cell Structure & Organelles");
  assert.equal(ws.plans[0]?.decks[0]?.theme, "ocean");

  // Move to unfiled and back
  ws = moveDemoPlanToSection(ws, "plan-1", null);
  assert.equal(ws.plans[0]?.sectionId, null);
  ws = moveDemoPlanToSection(ws, "plan-1", "nonexistent-section");
  assert.equal(ws.plans[0]?.sectionId, null);
  ws = moveDemoPlanToSection(ws, "plan-1", bioSection.id);
  assert.equal(ws.plans[0]?.sectionId, bioSection.id);

  // Delete plan
  ws = deleteDemoPlan(ws, "plan-1");
  assert.equal(ws.plans.length, 0);
});

test("demo-storage handles corrupt JSON and quota fallback gracefully", () => {
  const storage = makeMemoryStorage();
  storage.setItem(DEMO_STORAGE_KEY, "{not valid json");
  assert.deepEqual(loadDemoWorkspace(storage), emptyWorkspace());

  let attempts = 0;
  const flakyStorage: StorageLike = {
    getItem: () => null,
    removeItem: () => {},
    setItem: () => {
      attempts += 1;
      if (attempts === 1) throw new Error("QuotaExceededError");
    },
  };
  let ws = emptyWorkspace();
  ws = upsertDemoPlan(
    ws,
    createStoredDemoPlan({
      id: "p1",
      plan: sampleDemoPlan("Deck 1", ["Deck 1"]),
      decks: [sampleDeck("d1", "Deck 1", "garden", 4)],
    }),
  );
  assert.equal(saveDemoWorkspace(ws, flakyStorage), true);
  assert.equal(attempts, 2);
});

test("demoPlanToHomePlan preserves week plan grouping, theme, and cover metadata", () => {
  const stored = createStoredDemoPlan({
    id: "week-1",
    plan: sampleDemoPlan("Water Cycle Week", ["Evaporation", "Condensation", "Precipitation"]),
    decks: [
      sampleDeck("day-0", "Evaporation", "ocean", 6),
      sampleDeck("day-1", "Condensation", "chalkboard", 5),
      sampleDeck("day-2", "Precipitation", "garden", 7),
    ],
    now: "2026-12-20T12:00:00.000Z",
  });
  const home = demoPlanToHomePlan(stored);
  assert.equal(home.dayCount, 3);
  assert.equal(home.days.length, 3);
  assert.equal(home.days[0]?.theme, "ocean");
  assert.equal(home.days[0]?.coverTitle, "Evaporation Cover");
  assert.equal(home.days[0]?.coverSubtitle, "Core learning goal for today");
  assert.equal(totalSlides(home), 18);

  const cover = extractDeckCover(stored.decks[1]!);
  assert.equal(cover.slideCount, 5);
  assert.equal(cover.theme, "chalkboard");
});

test("dashboard filtering, section counts, and relative timestamps work cleanly", () => {
  const sections = [
    { id: "sec-sci", name: "Science" },
    { id: "sec-hist", name: "History" },
  ];
  const plans: HomePlan[] = [
    {
      id: "p1",
      title: "Photosynthesis",
      dayCount: 1,
      status: "ready",
      updatedAt: "2026-12-21T00:00:00.000Z",
      sectionId: "sec-sci",
      sourceCount: 1,
      days: [{ dayIndex: 1, title: "Photosynthesis", slideCount: 10, theme: "garden" }],
    },
    {
      id: "p2",
      title: "World War I Week",
      dayCount: 3,
      status: "ready",
      updatedAt: "2026-12-20T12:00:00.000Z",
      sectionId: "sec-hist",
      sourceCount: 2,
      days: [
        { dayIndex: 1, title: "Alliances", slideCount: 8, theme: "warm-paper" },
        { dayIndex: 2, title: "Trench Warfare", slideCount: 9, theme: "warm-paper" },
      ],
    },
    {
      id: "p3",
      title: "Fractions Review",
      dayCount: 1,
      status: "ready",
      updatedAt: "2026-12-19T12:00:00.000Z",
      sectionId: null,
      sourceCount: 1,
      days: [{ dayIndex: 1, title: "Fractions Review", slideCount: 6, theme: "minimal" }],
    },
  ];

  const counts = countBySection(plans, sections);
  assert.equal(counts.all, 3);
  assert.equal(counts.unfiled, 1);
  assert.equal(counts.bySection["sec-sci"], 1);
  assert.equal(counts.bySection["sec-hist"], 1);

  assert.equal(filterPlans(plans, { sectionFilter: "all" }).length, 3);
  assert.equal(filterPlans(plans, { sectionFilter: "unfiled" }).length, 1);
  assert.equal(filterPlans(plans, { sectionFilter: "sec-sci" }).length, 1);
  assert.equal(filterPlans(plans, { sectionFilter: "all", query: "trench" }).length, 1);
  assert.equal(filterPlans(plans, { sectionFilter: "all", query: "PHOTO" })[0]?.id, "p1");
  assert.equal(filterPlans(plans, { sectionFilter: "sec-sci", query: "trench" }).length, 0);

  const now = new Date("2026-12-21T12:00:00.000Z");
  assert.equal(formatRelativeTime("2026-12-21T11:59:45.000Z", now), "Just now");
  assert.equal(formatRelativeTime("2026-12-21T11:45:00.000Z", now), "15m ago");
  assert.equal(formatRelativeTime("2026-12-21T09:00:00.000Z", now), "3h ago");
  assert.equal(formatRelativeTime("2026-12-20T11:00:00.000Z", now), "Yesterday");
  assert.equal(formatRelativeTime("2026-12-17T12:00:00.000Z", now), "4d ago");
});

test("sectionDotColor is deterministic and recentPlans returns newest decks first", () => {
  const c1 = sectionDotColor("sec-sci");
  const c2 = sectionDotColor("sec-sci");
  assert.equal(c1, c2);
  assert.ok((SECTION_DOT_PALETTE as readonly string[]).includes(c1));
  assert.deepEqual([...STARTER_SECTION_SUGGESTIONS], ["Period 1", "Unit 1", "Science"]);

  const sample: HomePlan[] = [
    { id: "old", title: "Old", dayCount: 1, status: "ready", updatedAt: "2026-12-10T10:00:00.000Z", sectionId: null, sourceCount: 0, days: [] },
    { id: "newest", title: "Newest", dayCount: 1, status: "ready", updatedAt: "2026-12-25T10:00:00.000Z", sectionId: null, sourceCount: 0, days: [] },
    { id: "mid", title: "Mid", dayCount: 1, status: "ready", updatedAt: "2026-12-18T10:00:00.000Z", sectionId: null, sourceCount: 0, days: [] },
  ];
  assert.deepEqual(recentPlans(sample, 2).map((p) => p.id), ["newest", "mid"]);
});
