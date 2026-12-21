import type { AppError, Result } from "@/lib/domain/result";
import type { EditorDeck } from "@/lib/editor/types";

export type AutosaveStatus = "saved" | "dirty" | "saving" | "offline" | "error" | "conflict";

export interface AutosaveState {
  status: AutosaveStatus;
  version: number;
  updatedAt: string | null;
  pendingMutationId: string | null;
  lastError: string | null;
  conflictVersion: number | null;
  retryCount: number;
}

export interface PersistedDirtySnapshot {
  deck: EditorDeck;
  expectedVersion: number;
  mutationId: string;
  savedAt: string;
}

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface SaveTransportInput {
  deck: EditorDeck;
  expectedVersion: number;
  mutationId: string;
  keepalive?: boolean;
}

export interface SaveTransportOutcome {
  version: number;
  updatedAt: string;
  idempotent?: boolean;
}

export type SaveTransport = (input: SaveTransportInput) => Promise<Result<SaveTransportOutcome, AppError>>;

export interface AutosaveControllerOptions {
  transport: SaveTransport;
  initialVersion?: number;
  debounceMs?: number;
  maxWaitMs?: number;
  maxRetries?: number;
  baseBackoffMs?: number;
  storage?: KeyValueStorage | null;
  storageKey?: string;
  isOnline?: () => boolean;
  createMutationId?: () => string;
  now?: () => number;
}

type Listener = (state: AutosaveState) => void;

export class AutosaveController {
  private readonly transport: SaveTransport;
  private readonly debounceMs: number;
  private readonly maxWaitMs: number;
  private readonly maxRetries: number;
  private readonly baseBackoffMs: number;
  private readonly storage: KeyValueStorage | null;
  private readonly storageKey: string | null;
  private readonly isOnlineFn: () => boolean;
  private readonly createMutationId: () => string;
  private readonly now: () => number;

  private state: AutosaveState;
  private listeners = new Set<Listener>();

  private dirtyDeck: EditorDeck | null = null;
  private dirtyRevision = 0;
  private inFlight: Promise<void> | null = null;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private maxWaitTimer: ReturnType<typeof setTimeout> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private disposed = false;

  constructor(options: AutosaveControllerOptions) {
    this.transport = options.transport;
    this.debounceMs = options.debounceMs ?? 1_000;
    this.maxWaitMs = options.maxWaitMs ?? 5_000;
    this.maxRetries = options.maxRetries ?? 4;
    this.baseBackoffMs = options.baseBackoffMs ?? 500;
    this.storage = options.storage ?? null;
    this.storageKey = options.storageKey ?? null;
    this.isOnlineFn = options.isOnline ?? (() => (typeof navigator === "undefined" || typeof navigator.onLine !== "boolean" ? true : navigator.onLine));
    this.createMutationId = options.createMutationId ?? (() => crypto.randomUUID());
    this.now = options.now ?? (() => Date.now());

    this.state = {
      status: "saved",
      version: Math.max(1, options.initialVersion ?? 1),
      updatedAt: null,
      pendingMutationId: null,
      lastError: null,
      conflictVersion: null,
      retryCount: 0,
    };
  }

  getState(): AutosaveState {
    return { ...this.state };
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(patch: Partial<AutosaveState>): void {
    this.state = { ...this.state, ...patch };
    const snapshot = this.getState();
    for (const listener of this.listeners) listener(snapshot);
  }

  private persistDirty(deck: EditorDeck, mutationId: string): void {
    if (!this.storage || !this.storageKey) return;
    try {
      const payload: PersistedDirtySnapshot = {
        deck,
        expectedVersion: this.state.version,
        mutationId,
        savedAt: new Date(this.now()).toISOString(),
      };
      this.storage.setItem(this.storageKey, JSON.stringify(payload));
    } catch {
      // Ignore quota/private-mode storage failures; in-memory dirty queue still works.
    }
  }

  private clearPersistedDirty(): void {
    if (!this.storage || !this.storageKey) return;
    try {
      this.storage.removeItem(this.storageKey);
    } catch {
      // Ignore storage errors.
    }
  }

  /**
   * Recover an unsaved dirty snapshot stored prior to reload/offline close.
   * Returns the recovered snapshot if present and queues it for flush.
   */
  restorePendingFromStorage(): PersistedDirtySnapshot | null {
    if (!this.storage || !this.storageKey) return null;
    try {
      const raw = this.storage.getItem(this.storageKey);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as PersistedDirtySnapshot;
      if (!parsed?.deck?.slides?.length || !parsed.mutationId) return null;
      this.dirtyDeck = parsed.deck;
      this.dirtyRevision += 1;
      this.emit({
        status: this.isOnlineFn() ? "dirty" : "offline",
        version: Math.max(1, parsed.expectedVersion || this.state.version),
        pendingMutationId: parsed.mutationId,
        lastError: null,
        conflictVersion: null,
      });
      return parsed;
    } catch {
      return null;
    }
  }

  /**
   * Record a new deck edit. Coalesces rapid edits with 1,000 ms debounce and 5,000 ms max-wait.
   */
  schedule(deck: EditorDeck): void {
    if (this.disposed) return;

    this.dirtyDeck = deck;
    this.dirtyRevision += 1;
    const mutationId = this.createMutationId();
    this.persistDirty(deck, mutationId);
    this.clearRetryTimer();

    if (this.state.status === "conflict") {
      // Keep local snapshot saved, wait for explicit conflict resolution.
      this.emit({ pendingMutationId: mutationId });
      return;
    }

    if (!this.isOnlineFn()) {
      this.clearScheduleTimers();
      this.emit({
        status: "offline",
        pendingMutationId: mutationId,
        lastError: null,
      });
      return;
    }

    this.emit({
      status: this.inFlight ? "saving" : "dirty",
      pendingMutationId: mutationId,
      lastError: null,
      retryCount: 0,
    });

    if (this.debounceTimer) clearTimeout(this.debounceTimer);
    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = null;
      void this.flush();
    }, this.debounceMs);

    if (!this.maxWaitTimer) {
      this.maxWaitTimer = setTimeout(() => {
        this.maxWaitTimer = null;
        void this.flush();
      }, this.maxWaitMs);
    }
  }

  /**
   * Immediately flush the latest dirty snapshot. Safe to call on blur, route change,
   * visibilitychange (hidden), beforeunload (with keepalive: true), or manual retry.
   */
  async flush(options?: { keepalive?: boolean }): Promise<void> {
    if (this.disposed) return;
    this.clearScheduleTimers();
    this.clearRetryTimer();

    if (!this.dirtyDeck) {
      if (this.inFlight) await this.inFlight;
      return;
    }

    if (this.state.status === "conflict") return;

    if (!this.isOnlineFn()) {
      this.emit({ status: "offline", lastError: null });
      return;
    }

    if (this.inFlight) {
      await this.inFlight;
      const nextStatus = this.getState().status;
      if (this.dirtyDeck && nextStatus !== "conflict" && nextStatus !== "offline") {
        await this.flush(options);
      }
      return;
    }

    const deckToSave = this.dirtyDeck;
    const revAtStart = this.dirtyRevision;
    const mutationId = this.state.pendingMutationId ?? this.createMutationId();
    const expectedVersion = this.state.version;

    this.emit({
      status: "saving",
      pendingMutationId: mutationId,
      lastError: null,
    });

    const run = (async () => {
      let result: Result<SaveTransportOutcome, AppError>;
      try {
        result = await this.transport({
          deck: deckToSave,
          expectedVersion,
          mutationId,
          keepalive: options?.keepalive,
        });
      } catch (error) {
        result = {
          ok: false,
          error: {
            code: "INTERNAL_ERROR",
            message: error instanceof Error ? error.message : "Network error while saving.",
          },
        };
      }

      if (this.disposed) return;

      if (result.ok) {
        const nextVersion = result.value.version;
        const hasNewerEdits = this.dirtyRevision !== revAtStart;
        if (!hasNewerEdits) {
          this.dirtyDeck = null;
          this.clearPersistedDirty();
        }
        this.emit({
          status: hasNewerEdits ? "dirty" : "saved",
          version: nextVersion,
          updatedAt: result.value.updatedAt,
          pendingMutationId: hasNewerEdits ? this.state.pendingMutationId : null,
          lastError: null,
          conflictVersion: null,
          retryCount: 0,
        });
        return;
      }

      if (result.error.code === "VERSION_CONFLICT") {
        const currentVersion =
          typeof result.error.details?.currentVersion === "number"
            ? result.error.details.currentVersion
            : null;
        this.emit({
          status: "conflict",
          lastError: result.error.message,
          conflictVersion: currentVersion,
        });
        return;
      }

      if (!this.isOnlineFn()) {
        this.emit({
          status: "offline",
          lastError: null,
        });
        return;
      }

      const nextRetry = this.state.retryCount + 1;
      this.emit({
        status: "error",
        lastError: result.error.message,
        retryCount: nextRetry,
      });

      if (nextRetry <= this.maxRetries) {
        const delayMs = this.baseBackoffMs * Math.pow(2, nextRetry - 1);
        this.retryTimer = setTimeout(() => {
          this.retryTimer = null;
          void this.flush();
        }, delayMs);
      }
    })();

    this.inFlight = run;
    try {
      await run;
    } finally {
      if (this.inFlight === run) this.inFlight = null;
    }

    // If additional edits arrived while the request was in flight, flush them next.
    if (!this.disposed && this.dirtyDeck && this.state.status === "dirty") {
      await this.flush(options);
    }
  }

  handleOffline(): void {
    if (this.disposed) return;
    this.clearScheduleTimers();
    this.clearRetryTimer();
    if (this.dirtyDeck || this.state.status === "error" || this.state.status === "dirty") {
      this.emit({ status: "offline", lastError: null });
    }
  }

  handleOnline(): void {
    if (this.disposed) return;
    if (this.dirtyDeck && this.state.status !== "conflict") {
      this.emit({ retryCount: 0, lastError: null });
      void this.flush();
    }
  }

  resolveWithLatest(version: number, updatedAt: string | null = null): void {
    this.clearScheduleTimers();
    this.clearRetryTimer();
    this.dirtyDeck = null;
    this.clearPersistedDirty();
    this.emit({
      status: "saved",
      version: Math.max(1, version),
      updatedAt,
      pendingMutationId: null,
      lastError: null,
      conflictVersion: null,
      retryCount: 0,
    });
  }

  dispose(): void {
    this.disposed = true;
    this.clearScheduleTimers();
    this.clearRetryTimer();
    this.listeners.clear();
  }

  private clearScheduleTimers(): void {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    if (this.maxWaitTimer) {
      clearTimeout(this.maxWaitTimer);
      this.maxWaitTimer = null;
    }
  }

  private clearRetryTimer(): void {
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
  }
}
