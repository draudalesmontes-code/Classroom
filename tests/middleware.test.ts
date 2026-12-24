import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest, NextResponse } from "next/server";
import { copyCookies, isPublic, shouldRejectUser, updateSession } from "../src/lib/supabase/middleware";

test("demo API routes skip the login redirect", () => {
  assert.equal(isPublic("/api/demo/pptx"), true);
  assert.equal(isPublic("/plans/abc"), false);
});

test("shouldRejectUser flags only authenticated users outside the allowlist", () => {
  const previous = process.env.ALLOWED_EMAILS;
  process.env.ALLOWED_EMAILS = "teacher@example.com";
  try {
    const verified = { email: "Teacher@example.com", email_confirmed_at: "2026-12-01T00:00:00Z", user_metadata: {} };
    assert.equal(shouldRejectUser(verified), false);
    assert.equal(shouldRejectUser({ ...verified, email: "stranger@example.com" }), true);
    assert.equal(shouldRejectUser({ ...verified, email_confirmed_at: null }), true);
    assert.equal(shouldRejectUser(null), false);
    process.env.ALLOWED_EMAILS = "";
    assert.equal(shouldRejectUser(verified), true);
  } finally {
    if (previous === undefined) delete process.env.ALLOWED_EMAILS;
    else process.env.ALLOWED_EMAILS = previous;
  }
});

test("copyCookies carries cleared session cookies onto the rejection response", () => {
  const from = NextResponse.next();
  from.cookies.set("sb-project-auth-token", "", { maxAge: 0, path: "/" });
  const to = copyCookies(from, NextResponse.redirect("http://localhost:3000/login?error=not-invited"));
  const cookie = to.cookies.get("sb-project-auth-token");
  assert.ok(cookie);
  assert.equal(cookie.value, "");
  assert.equal(cookie.maxAge, 0);
});

test("demo routes stay exempt from the session check even without Supabase configured", async () => {
  const previousUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const previousKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  try {
    const demo = await updateSession(new NextRequest("http://localhost:3000/api/demo/pptx"));
    assert.equal(demo.status, 200);
    assert.equal(demo.headers.get("location"), null);
    const page = await updateSession(new NextRequest("http://localhost:3000/plans/abc"));
    assert.equal(page.status, 307);
    assert.match(page.headers.get("location") ?? "", /\/login\?error=config$/);
  } finally {
    if (previousUrl !== undefined) process.env.NEXT_PUBLIC_SUPABASE_URL = previousUrl;
    if (previousKey !== undefined) process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = previousKey;
  }
});
