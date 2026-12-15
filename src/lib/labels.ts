export function statusLabel(status: string): string {
  switch (status) {
    case "draft":
      return "Starting";
    case "outlining":
      return "Drafting outline";
    case "outline":
      return "Outline ready";
    case "generating":
      return "Writing decks";
    case "ready":
      return "Ready";
    case "error":
      return "Needs attention";
    default:
      return "In progress";
  }
}

export function operationLabel(operation: string): string {
  switch (operation) {
    case "generateOutline":
      return "Outline";
    case "generateDeck":
      return "Deck";
    case "regenerateSlides":
      return "Regenerate slides";
    default:
      return operation;
  }
}

export function formatWhen(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function formatUsd(value: number): string {
  if (!Number.isFinite(value)) return "$0.00";
  if (value > 0 && value < 0.01) return `$${value.toFixed(4)}`;
  return `$${value.toFixed(2)}`;
}

export function asNumber(value: unknown): number {
  const number = typeof value === "number" ? value : Number(value);
  return Number.isFinite(number) ? number : 0;
}

export function asStrings(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === "string");
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value) as unknown;
      if (Array.isArray(parsed)) return parsed.filter((item): item is string => typeof item === "string");
    } catch {
      return [];
    }
  }
  return [];
}
