import assert from "node:assert/strict";
import test from "node:test";
import { AutosaveController } from "../src/lib/domain/autosave-controller";
import { err, ok } from "../src/lib/domain/result";
import { InMemoryDeckRepository, InMemoryKeyValueStorage } from "../src/lib/adapters/memory";
import type { EditorDeck } from "../src/lib/editor/types";

function makeDeck(id: string, title = "Photosynthesis"): EditorDeck {
  return {
    id,
    title,
    theme: "classroom-light",
    slides: [
      {
        id: crypto.randomUUID(),
        position: 0,
        locked: false,
        marked: false,
        notes: "Intro notes",
        elements: [
          { id: "title", kind: "title", text: title, position: 0 },
          { id: "b1", kind: "bullet", text: "Sunlight powers plants", position: 1 },
        ],
        citations: [],
        animations: [],
      },
    ],
  };
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

test("AutosaveController coalesces rapid edits via debounce into a single save", async () => {
  const repo = new InMemoryDeckRepository();
  const deck = makeDeck(crypto.randomUUID());
  repo.seed("user-a", deck, 1);

  const calls: string[] = [];
  const controller = new AutosaveController({
    debounceMs: 40,
    maxWaitMs: 250,
    initialVersion: 1,
    transport: async (input) => {
      calls.push(input.deck.title);
      return repo.saveDeckV2({
        userId: "user-a",
        deck: input.deck,
        expectedVersion: input.expectedVersion,
        mutationId: input.mutationId,
      });
    },
  });

  controller.schedule({ ...deck, title: "Draft 1" });
  await wait(15);
  controller.schedule({ ...deck, title: "Draft 2" });
  await wait(15);
  controller.schedule({ ...deck, title: "Draft 3" });
  await wait(80);

  assert.deepEqual(calls, ["Draft 3"]);
  assert.equal(controller.getState().status, "saved");
  assert.equal(controller.getState().version, 2);
  controller.dispose();
});

test("AutosaveController flushes on max-wait even during continuous rapid edits", async () => {
  const repo = new InMemoryDeckRepository();
  const deck = makeDeck(crypto.randomUUID());
  repo.seed("user-a", deck, 1);

  let saveCount = 0;
  const controller = new AutosaveController({
    debounceMs: 80,
    maxWaitMs: 90,
    initialVersion: 1,
    transport: async (input) => {
      saveCount += 1;
      return repo.saveDeckV2({
        userId: "user-a",
        deck: input.deck,
        expectedVersion: input.expectedVersion,
        mutationId: input.mutationId,
      });
    },
  });

  // Schedule every 30ms (faster than 80ms debounce) for 130ms -> maxWait (90ms) must trigger a flush
  controller.schedule({ ...deck, title: "Edit 1" });
  await wait(30);
  controller.schedule({ ...deck, title: "Edit 2" });
  await wait(30);
  controller.schedule({ ...deck, title: "Edit 3" });
  await wait(60);

  assert.ok(saveCount >= 1, "Expected max-wait timer to flush during continuous typing");
  controller.dispose();
});

test("AutosaveController queues offline edits in storage and auto-flushes on online", async () => {
  const repo = new InMemoryDeckRepository();
  const storage = new InMemoryKeyValueStorage();
  const deck = makeDeck(crypto.randomUUID());
  repo.seed("user-a", deck, 1);

  let online = false;
  const controller = new AutosaveController({
    debounceMs: 20,
    maxWaitMs: 100,
    initialVersion: 1,
    storage,
    storageKey: "dirty:" + deck.id,
    isOnline: () => online,
    transport: async (input) =>
      repo.saveDeckV2({
        userId: "user-a",
        deck: input.deck,
        expectedVersion: input.expectedVersion,
        mutationId: input.mutationId,
      }),
  });

  controller.schedule({ ...deck, title: "Edited Offline" });
  assert.equal(controller.getState().status, "offline");
  assert.ok(storage.getItem("dirty:" + deck.id), "Dirty snapshot must be persisted locally while offline");

  // Come back online -> auto-flush
  online = true;
  controller.handleOnline();
  await wait(40);

  assert.equal(controller.getState().status, "saved");
  assert.equal(controller.getState().version, 2);
  assert.equal(storage.getItem("dirty:" + deck.id), null, "Dirty snapshot cleared once saved");

  const loaded = await repo.loadDeck("user-a", deck.id);
  assert.equal(loaded.ok && loaded.value.deck.title, "Edited Offline");
  controller.dispose();
});

test("AutosaveController retries with the same mutationId for idempotent persistence", async () => {
  const repo = new InMemoryDeckRepository();
  const deck = makeDeck(crypto.randomUUID());
  repo.seed("user-a", deck, 1);

  const seenMutationIds: string[] = [];
  let attempt = 0;

  const controller = new AutosaveController({
    debounceMs: 10,
    maxWaitMs: 50,
    baseBackoffMs: 20,
    maxRetries: 3,
    initialVersion: 1,
    transport: async (input) => {
      seenMutationIds.push(input.mutationId);
      attempt += 1;
      // First attempt actually writes to server, but response is lost (simulated network error)
      const saved = await repo.saveDeckV2({
        userId: "user-a",
        deck: input.deck,
        expectedVersion: input.expectedVersion,
        mutationId: input.mutationId,
      });
      if (attempt === 1) {
        return err("INTERNAL_ERROR", "Connection dropped after write");
      }
      return saved;
    },
  });

  controller.schedule({ ...deck, title: "Idempotent Title" });
  await wait(120);

  assert.equal(attempt, 2);
  assert.equal(seenMutationIds[0], seenMutationIds[1], "Retry must reuse identical clientMutationId");
  assert.equal(controller.getState().status, "saved");
  assert.equal(controller.getState().version, 2, "Idempotent retry must not double-increment version");
  controller.dispose();
});

test("AutosaveController surfaces VERSION_CONFLICT (409) and recovers cleanly with resolveWithLatest", async () => {
  const repo = new InMemoryDeckRepository();
  const deck = makeDeck(crypto.randomUUID());
  repo.seed("user-a", deck, 1);

  // Another tab bumps server version to 2
  const otherTab = await repo.saveDeckV2({
    userId: "user-a",
    deck: { ...deck, title: "Other Tab Edit" },
    expectedVersion: 1,
    mutationId: "other-tab-1",
  });
  assert.ok(otherTab.ok && otherTab.value.version === 2);

  // Local controller still thinks version is 1
  const controller = new AutosaveController({
    debounceMs: 10,
    maxWaitMs: 50,
    initialVersion: 1,
    transport: async (input) =>
      repo.saveDeckV2({
        userId: "user-a",
        deck: input.deck,
        expectedVersion: input.expectedVersion,
        mutationId: input.mutationId,
      }),
  });

  controller.schedule({ ...deck, title: "Stale Local Edit" });
  await controller.flush();

  const state = controller.getState();
  assert.equal(state.status, "conflict");
  assert.equal(state.conflictVersion, 2);

  // Resolve by adopting latest server version
  controller.resolveWithLatest(2, new Date().toISOString());
  assert.equal(controller.getState().status, "saved");
  assert.equal(controller.getState().version, 2);
  controller.dispose();
});
