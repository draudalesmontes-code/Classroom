export class UserError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UserError";
  }
}

export function publicError(error: unknown): string {
  if (error instanceof UserError && error.message.length > 0 && error.message.length < 280) {
    return error.message;
  }
  const detail = error instanceof Error ? error.message.slice(0, 180) : "error";
  if (!/sk-|bearer |api[_-]?key/i.test(detail)) {
    console.error("homeroom", detail);
  } else {
    console.error("homeroom", "request failed");
  }
  return "Something went wrong. Try again.";
}

export function openAiRequestError(error: { status?: number; code?: string | null; type?: string | null }) {
  if (error.code !== "insufficient_quota" && error.type !== "insufficient_quota") {
    if (error.status === 401) return new UserError("OpenAI rejected the API key. Check the server configuration.");
    if (error.status === 429) return new UserError("OpenAI is rate-limiting this key. Wait a minute and try again.");
    return new UserError("OpenAI had an error. Try again in a moment.");
  }
  return new UserError(
    "AI is unavailable right now: the OpenAI account has no credits left. Your slides were not changed.",
  );
}
