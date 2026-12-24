/**
 * Pure, framework-free auth rules for Homeroom's invite-only sign-in.
 *
 * This module has no "server-only" import so the Node test runner can load it.
 * Application code should import from "./allowlist", which is server-only and re-exports everything here.
 */

export type EnvLike = Readonly<Record<string, string | undefined>>;

/** Minimal shape of a Supabase auth user needed for the allowlist check. */
export type AllowlistUser = {
  email?: string | null;
  email_confirmed_at?: string | null;
  user_metadata?: Record<string, unknown> | null;
} | null | undefined;

export type AllowlistOptions = {
  /** Raw comma-separated list. Defaults to env.ALLOWED_EMAILS. */
  allowedEmails?: string;
  env?: EnvLike;
};

/** True when running a production deployment (Next production build or Vercel production). */
export function isProductionEnv(env: EnvLike = process.env): boolean {
  return env.NODE_ENV === "production" || env.VERCEL_ENV === "production";
}

/** Parse "a@example.com, B@example.com,," into a set of trimmed lowercase emails. */
export function parseAllowedEmails(raw: string | undefined | null): ReadonlySet<string> {
  const set = new Set<string>();
  if (typeof raw !== "string") return set;
  for (const entry of raw.split(",")) {
    const email = entry.trim().toLowerCase();
    if (email) set.add(email);
  }
  return set;
}

/**
 * Exact, case-insensitive match of an email against ALLOWED_EMAILS.
 * An empty or missing list denies everyone in every environment (fail closed).
 * No substring, wildcard, domain, or "+" alias matching.
 */
export function isEmailAllowed(email: string | null | undefined, options: AllowlistOptions = {}): boolean {
  if (typeof email !== "string") return false;
  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;
  const env = options.env ?? process.env;
  const allowed = parseAllowedEmails(options.allowedEmails ?? env.ALLOWED_EMAILS);
  if (allowed.size === 0) return false;
  return allowed.has(normalized);
}

/**
 * A user is allowed only when:
 * - it has a non-empty email,
 * - email_confirmed_at is present,
 * - user_metadata.email_verified is not false,
 * - and the email exactly matches an entry in ALLOWED_EMAILS.
 */
export function isUserAllowed(user: AllowlistUser, options: AllowlistOptions = {}): boolean {
  if (!user) return false;
  if (typeof user.email !== "string" || !user.email.trim()) return false;
  if (typeof user.email_confirmed_at !== "string" || !user.email_confirmed_at.trim()) return false;
  if (user.user_metadata && user.user_metadata.email_verified === false) return false;
  return isEmailAllowed(user.email, options);
}

/**
 * Allow only same-site relative paths: must start with "/" but not "//" or "/\\",
 * and must not contain backslashes or control characters. Anything else falls back to "/".
 */
export function safeRelativePath(value: string | null | undefined): string {
  if (typeof value !== "string" || !value) return "/";
  if (!value.startsWith("/")) return "/";
  if (value.startsWith("//") || value.startsWith("/\\")) return "/";
  if (value.includes("\\")) return "/";
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(value)) return "/";
  try {
    const base = "https://homeroom.invalid";
    if (new URL(value, base).origin !== base) return "/";
  } catch {
    return "/";
  }
  return value;
}

export class SiteUrlError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SiteUrlError";
  }
}

export type SiteUrlOptions = {
  env?: EnvLike;
  /** Request Origin header; only used as a fallback on localhost in non-production. */
  requestOrigin?: string | null;
};

function parseHttpUrl(value: string): URL | null {
  try {
    const url = new URL(value);
    if (url.protocol === "https:" || url.protocol === "http:") return url;
  } catch {
    return null;
  }
  return null;
}

function isLoopback(url: URL): boolean {
  return url.hostname === "localhost" || url.hostname === "127.0.0.1" || url.hostname === "[::1]";
}

/**
 * Resolve the site origin used for auth redirect URLs.
 * - If SITE_URL is set it always wins (must be a valid http(s) URL, otherwise SiteUrlError).
 * - In production, SITE_URL is required; request headers are never trusted.
 * - Outside production only, a localhost / 127.0.0.1 request origin may be used as a fallback.
 */
export function resolveSiteUrl(options: SiteUrlOptions = {}): string {
  const env = options.env ?? process.env;
  const configured = env.SITE_URL?.trim() ?? "";
  if (configured) {
    const url = parseHttpUrl(configured);
    if (!url) throw new SiteUrlError("SITE_URL must be an absolute http(s) URL.");
    return url.origin;
  }
  if (isProductionEnv(env)) {
    throw new SiteUrlError("SITE_URL must be set in production.");
  }
  const origin = options.requestOrigin?.trim() ?? "";
  const url = origin ? parseHttpUrl(origin) : null;
  if (url && isLoopback(url)) return url.origin;
  throw new SiteUrlError("No site URL available. Set SITE_URL or sign in from localhost during development.");
}
