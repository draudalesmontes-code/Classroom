"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AutosaveController,
  type AutosaveState,
  type PersistedDirtySnapshot,
  type SaveTransport,
} from "@/lib/domain/autosave-controller";
import type { EditorDeck } from "@/lib/editor/types";

export interface UseAutosaveOptions {
  deckId: string;
  transport: SaveTransport;
  initialVersion?: number;
  debounceMs?: number;
  maxWaitMs?: number;
  onRecovered?: (snapshot: PersistedDirtySnapshot) => void;
}

export function useAutosave(options: UseAutosaveOptions) {
  const transportRef = useRef(options.transport);
  transportRef.current = options.transport;

  const onRecoveredRef = useRef(options.onRecovered);
  onRecoveredRef.current = options.onRecovered;

  const controllerRef = useRef<AutosaveController | null>(null);
  if (!controllerRef.current) {
    controllerRef.current = new AutosaveController({
      transport: (input) => transportRef.current(input),
      initialVersion: options.initialVersion ?? 1,
      debounceMs: options.debounceMs ?? 1_000,
      maxWaitMs: options.maxWaitMs ?? 5_000,
      storage: typeof window !== "undefined" ? window.localStorage : null,
      storageKey: `homeroom:autosave:dirty:${options.deckId}`,
    });
  }

  const [state, setState] = useState<AutosaveState>(() => controllerRef.current!.getState());

  useEffect(() => {
    const controller = controllerRef.current!;
    const unsubscribe = controller.subscribe(setState);

    const recovered = controller.restorePendingFromStorage();
    if (recovered) {
      onRecoveredRef.current?.(recovered);
      if (typeof navigator === "undefined" || navigator.onLine) {
        void controller.flush();
      }
    }

    const onOnline = () => controller.handleOnline();
    const onOffline = () => controller.handleOffline();
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        void controller.flush({ keepalive: true });
      }
    };
    const onBeforeUnload = () => {
      void controller.flush({ keepalive: true });
    };

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("beforeunload", onBeforeUnload);

    return () => {
      unsubscribe();
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("beforeunload", onBeforeUnload);
      controller.dispose();
    };
  }, [options.deckId]);

  const schedule = useCallback((deck: EditorDeck) => {
    controllerRef.current?.schedule(deck);
  }, []);

  const flush = useCallback((opts?: { keepalive?: boolean }) => {
    return controllerRef.current?.flush(opts) ?? Promise.resolve();
  }, []);

  const resolveWithLatest = useCallback((version: number, updatedAt: string | null = null) => {
    controllerRef.current?.resolveWithLatest(version, updatedAt);
  }, []);

  return {
    state,
    schedule,
    flush,
    resolveWithLatest,
  };
}
