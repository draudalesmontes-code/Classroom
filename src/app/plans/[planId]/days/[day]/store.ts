import type { EditorDeck } from "@/lib/editor/types";
import { persist } from "./editor-actions";

export interface EditorStore {
  load(): EditorDeck;
  save(deck: EditorDeck): Promise<boolean>;
}
export class LocalStore implements EditorStore {
  constructor(
    private seed: EditorDeck,
    private seeded: boolean,
  ) {}
  load() {
    if (!this.seeded)
      try {
        const deck = JSON.parse(localStorage.getItem("homeroom:demo") || "null");
        if (deck?.slides?.length) return deck as EditorDeck;
      } catch {}
    return this.seed;
  }
  async save(deck: EditorDeck) {
    localStorage.setItem("homeroom:demo", JSON.stringify(deck));
    return true;
  }
}
export class SupabaseStore implements EditorStore {
  constructor(private initial: EditorDeck) {}
  load() {
    return this.initial;
  }
  save = persist;
}
