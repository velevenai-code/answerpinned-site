import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { visibilityScore } from "../lib/score.js";

test("score is pending when nothing is stored", () => {
  assert.equal(visibilityScore([]), null);
  assert.equal(visibilityScore(null), null);
});

test("score stays pending while any check is unknown", () => {
  assert.equal(visibilityScore([
    { status: "pass", weight: 2 },
    { status: "unknown", weight: 1 },
  ]), null);
});

test("score uses only pass and fail weights", () => {
  assert.equal(visibilityScore([
    { status: "pass", weight: 2 },
    { status: "fail", weight: 1 },
  ]), 67);
  assert.equal(visibilityScore([
    { status: "fail", weight: 1 },
    { status: "fail", weight: 1 },
  ]), 0);
  assert.equal(visibilityScore([{ status: "pass", weight: 3 }]), 100);
});

test("a bad weight does not produce a number", () => {
  assert.equal(visibilityScore([{ status: "pass", weight: 0 }]), null);
  assert.equal(visibilityScore([{ status: "pass", weight: "high" }]), null);
});

test("browser and edge copies of the score stay identical", () => {
  const browser = readFileSync(new URL("../lib/score.js", import.meta.url), "utf8");
  const edge = readFileSync(new URL("../../supabase/functions/_shared/score.js", import.meta.url), "utf8");
  assert.equal(browser, edge);
});

test("the migration keeps the same pending rule", () => {
  const sql = readFileSync(new URL("../../supabase/migrations/20261203120000_portal_phase1.sql", import.meta.url), "utf8");
  assert.match(sql, /status not in \('pass', 'fail'\)/);
  assert.match(sql, /enable row level security/);
  assert.match(sql, /plans_insert_free_audit/);
  assert.match(sql, /author_role = 'client'/);
  assert.match(sql, /stripe_events/);
  assert.doesNotMatch(sql, /hardship/i);
});
