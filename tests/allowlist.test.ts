import assert from "node:assert/strict";
import test from "node:test";
import {
  isEmailAllowed,
  isUserAllowed,
  parseAllowedEmails,
  resolveSiteUrl,
  safeRelativePath,
  SiteUrlError,
} from "../src/lib/auth/allowlist-core";

// Placeholder emails only; never real addresses.
const LIST = "teacher@example.com, assistant@example.org";
const prod = { NODE_ENV: "production", ALLOWED_EMAILS: LIST };
const verified = (email: string) => ({
  email,
  email_confirmed_at: "2026-12-01T00:00:00Z",
  user_metadata: { email_verified: true },
});

test("parses ALLOWED_EMAILS with trimming, lowercasing, and empty entries dropped", () => {
  assert.deepEqual([...parseAllowedEmails("  Teacher@Example.COM ,, assistant@example.org, ")], [
    "teacher@example.com",
    "assistant@example.org",
  ]);
  assert.equal(parseAllowedEmails(undefined).size, 0);
  assert.equal(parseAllowedEmails("  , ,").size, 0);
});

test("fails closed in production when ALLOWED_EMAILS is missing, empty, or whitespace", () => {
  for (const raw of [undefined, "", "   ", " , , "]) {
    const env = { NODE_ENV: "production", ...(raw === undefined ? {} : { ALLOWED_EMAILS: raw }) };
    assert.equal(isEmailAllowed("teacher@example.com", { env }), false);
    assert.equal(isUserAllowed(verified("teacher@example.com"), { env }), false);
  }
  const vercelProd = { NODE_ENV: "development", VERCEL_ENV: "production" };
  assert.equal(isUserAllowed(verified("teacher@example.com"), { env: vercelProd }), false);
});

test("fails closed outside production too when ALLOWED_EMAILS is unset", () => {
  assert.equal(isUserAllowed(verified("teacher@example.com"), { env: { NODE_ENV: "development" } }), false);
});

test("accepts a listed, verified email regardless of input case or surrounding spaces", () => {
  assert.equal(isUserAllowed(verified("teacher@example.com"), { env: prod }), true);
  assert.equal(isUserAllowed(verified("  TEACHER@Example.com "), { env: prod }), true);
  assert.equal(isUserAllowed(verified("assistant@example.org"), { env: prod }), true);
  assert.equal(isEmailAllowed("Assistant@Example.org", { allowedEmails: LIST }), true);
});

test("rejects unverified emails", () => {
  assert.equal(isUserAllowed({ email: "teacher@example.com" }, { env: prod }), false);
  assert.equal(isUserAllowed({ email: "teacher@example.com", email_confirmed_at: null }, { env: prod }), false);
  assert.equal(isUserAllowed({ email: "teacher@example.com", email_confirmed_at: "" }, { env: prod }), false);
  assert.equal(
    isUserAllowed(
      { email: "teacher@example.com", email_confirmed_at: "2026-12-01T00:00:00Z", user_metadata: { email_verified: false } },
      { env: prod },
    ),
    false,
  );
});

test("rejects unlisted emails, including substring, domain, and +alias near-misses", () => {
  for (const email of [
    "stranger@example.com",
    "teacher@example.com.evil.test",
    "xteacher@example.com",
    "teacher@example.co",
    "teacher+alias@example.com",
    "other@example.org",
    "example.com",
  ]) {
    assert.equal(isUserAllowed(verified(email), { env: prod }), false, email);
  }
  assert.equal(isUserAllowed(verified(""), { env: prod }), false);
  assert.equal(isUserAllowed({ ...verified("teacher@example.com"), email: null }, { env: prod }), false);
  assert.equal(isUserAllowed(null, { env: prod }), false);
  assert.equal(isUserAllowed(undefined, { env: prod }), false);
});

test("resolveSiteUrl pins to SITE_URL in production and strips trailing slashes", () => {
  assert.equal(
    resolveSiteUrl({ env: { NODE_ENV: "production", SITE_URL: "https://homeroom.example.com/" }, requestOrigin: "https://evil.example" }),
    "https://homeroom.example.com",
  );
  assert.equal(
    resolveSiteUrl({ env: { VERCEL_ENV: "production", SITE_URL: "https://homeroom.example.com" }, requestOrigin: "http://localhost:3000" }),
    "https://homeroom.example.com",
  );
});

test("resolveSiteUrl rejects missing or invalid SITE_URL in production", () => {
  assert.throws(() => resolveSiteUrl({ env: { NODE_ENV: "production" }, requestOrigin: "http://localhost:3000" }), SiteUrlError);
  assert.throws(() => resolveSiteUrl({ env: { NODE_ENV: "production", SITE_URL: "not a url" } }), SiteUrlError);
  assert.throws(() => resolveSiteUrl({ env: { NODE_ENV: "production", SITE_URL: "javascript:alert(1)" } }), SiteUrlError);
});

test("resolveSiteUrl allows localhost origin fallback only in non-production dev", () => {
  const dev = { NODE_ENV: "development" };
  assert.equal(resolveSiteUrl({ env: dev, requestOrigin: "http://localhost:3000" }), "http://localhost:3000");
  assert.equal(resolveSiteUrl({ env: dev, requestOrigin: "http://127.0.0.1:3000" }), "http://127.0.0.1:3000");
  assert.equal(resolveSiteUrl({ env: { ...dev, SITE_URL: "https://homeroom.example.com/" } }), "https://homeroom.example.com");
  assert.throws(() => resolveSiteUrl({ env: dev, requestOrigin: "https://evil.example" }), SiteUrlError);
  assert.throws(() => resolveSiteUrl({ env: dev, requestOrigin: null }), SiteUrlError);
  assert.throws(() => resolveSiteUrl({ env: { NODE_ENV: "production" }, requestOrigin: "http://localhost:3000" }), SiteUrlError);
});

test("safeRelativePath only allows same-site relative paths", () => {
  assert.equal(safeRelativePath("/plans/abc?x=1"), "/plans/abc?x=1");
  for (const bad of [null, "", "https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)", "/a\\b", "/\n/evil"]) {
    assert.equal(safeRelativePath(bad), "/", String(bad));
  }
  assert.equal(safeRelativePath("/a\nb"), "/");
});
