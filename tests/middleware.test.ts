import assert from "node:assert/strict";
import test from "node:test";
import { isPublic } from "../src/lib/supabase/middleware";

test("demo API routes skip the login redirect", () => {
  assert.equal(isPublic("/api/demo/pptx"), true);
  assert.equal(isPublic("/plans/abc"), false);
});
