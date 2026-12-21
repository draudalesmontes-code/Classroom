import assert from "node:assert/strict";
import test from "node:test";
import {
  InMemoryDeckRepository,
  InMemoryKeyValueStorage,
  InMemoryRevisionRepository,
  InMemoryTeacherProfileRepository,
} from "../src/lib/adapters/memory";
import { AutosaveController } from "../src/lib/domain/autosave-controller";
import type { EditorDeck } from "../src/lib/editor/types";
import { AutosaveService } from "../src/lib/services/autosave-service";
import { StyleMemoryService } from "../src/lib/services/style-memory-service";

function makeDeck(id: string, title: string, bulletText: string): EditorDeck {
  return {
    id,
    title,
    theme: "science-lab",
    slides: [
      {
        id: crypto.randomUUID(),
        position: 0,
        locked: false,
        marked: false,
        notes: "Teacher notes",
        elements: [
          { id: "title", kind: "title", text: title, position: 0 },
          { id: "b1", kind: "bullet", text: bulletText, position: 1 },
        ],
        citations: [],
        animations: [],
      },
    ],
  };
}

test("end-to-end: edit deck -> offline edit + reload recovery -> style profile across plans -> revision restore", async () => {
  const userId = "teacher-1";
  const deckRepo = new InMemoryDeckRepository();
  const revRepo = new InMemoryRevisionRepository();
  const profileRepo = new InMemoryTeacherProfileRepository();
  const storage = new InMemoryKeyValueStorage();

  const autosaveService = new AutosaveService(deckRepo, revRepo, 25, 0);
  const styleService = new StyleMemoryService(profileRepo);

  // 1. Seed deck v1 & save initial edit (creates v2 + auto checkpoint)
  const deckId = crypto.randomUUID();
  const initialDeck = makeDeck(deckId, "Water Cycle", "Evaporation lifts water vapor");
  deckRepo.seed(userId, initialDeck, 1);

  const firstSave = await autosaveService.saveDeck({
    userId,
    deck: { ...initialDeck, title: "Water Cycle — Day 1" },
    expectedVersion: 1,
    mutationId: "m-1",
    lastCheckpointAtMs: null,
  });
  assert.equal(firstSave.ok, true);
  if (!firstSave.ok) return;
  assert.equal(firstSave.value.version, 2);
  assert.equal(firstSave.value.checkpointCreated, true);

  // 2. Simulate offline edit in session 1 (persisted to browser storage, not yet on server)
  let online = false;
  const session1 = new AutosaveController({
    debounceMs: 10,
    maxWaitMs: 50,
    initialVersion: 2,
    storage,
    storageKey: "dirty:" + deckId,
    isOnline: () => online,
    transport: (input) =>
      autosaveService.saveDeck({
        userId,
        deck: input.deck,
        expectedVersion: input.expectedVersion,
        mutationId: input.mutationId,
        lastCheckpointAtMs: 0,
      }),
  });
  const offlineDeck = { ...initialDeck, title: "Water Cycle — Offline Edit" };
  session1.schedule(offlineDeck);
  assert.equal(session1.getState().status, "offline");
  session1.dispose();

  // 3. Simulate browser reload while back online -> recovers dirty snapshot and flushes to server (v3)
  online = true;
  const session2 = new AutosaveController({
    debounceMs: 10,
    maxWaitMs: 50,
    initialVersion: 2,
    storage,
    storageKey: "dirty:" + deckId,
    isOnline: () => online,
    transport: (input) =>
      autosaveService.saveDeck({
        userId,
        deck: input.deck,
        expectedVersion: input.expectedVersion,
        mutationId: input.mutationId,
        lastCheckpointAtMs: 0,
      }),
  });
  const recovered = session2.restorePendingFromStorage();
  assert.ok(recovered, "Reload should recover unsaved offline edit from storage");
  assert.equal(recovered.deck.title, "Water Cycle — Offline Edit");
  await session2.flush();
  assert.equal(session2.getState().status, "saved");
  assert.equal(session2.getState().version, 3);
  session2.dispose();

  // 4. Persistent teacher style memory across plans
  const savedStyle = await styleService.saveStyleSample({
    userId,
    styleSummary: "Short punchy titles, 3 bullets/slide, warm formative check questions.",
    sampleName: "biology-style.pptx",
    sampleType: "pptx",
  });
  assert.equal(savedStyle.ok, true);
  await styleService.updatePreferences(userId, { defaultTheme: "science-lab", defaultClassMinutes: 50 });

  // Later session / new plan reads the exact same profile
  const loadedProfile = await styleService.getProfile(userId);
  assert.equal(loadedProfile.ok, true);
  if (loadedProfile.ok) {
    assert.equal(loadedProfile.value?.styleSampleName, "biology-style.pptx");
    assert.equal(loadedProfile.value?.preferences.defaultTheme, "science-lab");
    assert.equal(loadedProfile.value?.preferences.defaultClassMinutes, 50);
  }

  // 5. Revision history & 1-click restore back to Day 1 title (v2 checkpoint)
  const revisions = await autosaveService.listRevisions(userId, deckId);
  assert.equal(revisions.ok, true);
  if (!revisions.ok) return;
  assert.ok(revisions.value.length >= 2);
  const earliest = revisions.value.at(-1)!;
  assert.equal(earliest.title, "Water Cycle — Day 1");

  const restored = await autosaveService.restoreRevision({
    userId,
    deckId,
    revisionId: earliest.id,
    expectedVersion: 3,
    currentTheme: "science-lab",
  });
  assert.equal(restored.ok, true);
  if (restored.ok) {
    assert.equal(restored.value.deck.title, "Water Cycle — Day 1");
    assert.equal(restored.value.version, 4);
  }
});
