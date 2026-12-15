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
