import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { PLANS } from "../lib/plans.js";
import { scoreCardHtml } from "../lib/render.js";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("Keep Pinned Plus states the threshold, the price, and the separate fix", () => {
  assert.equal(PLANS.plus.priceLabel, "$249");
  assert.match(PLANS.plus.blurb, /2 or more locations/);
  assert.match(PLANS.plus.blurb, /10 or more employees/);
  assert.match(PLANS.plus.note, /\$260/);
  assert.match(PLANS.plus.note, /not included/);
  for (const file of ["pricing.html", "index.html", "services.html", "checkout/upkeep-249.html"]) {
    const html = read(file);
    assert.match(html, /10\+ employees|10 or more employees/);
    assert.match(html, /\$249/);
    assert.doesNotMatch(html, /Dedicated reputation/);
    assert.doesNotMatch(html, /16\+ people/);
    assert.doesNotMatch(html, /2–9 locations, or 16/);
  }
});

test("the existing $249 Payment Link is unchanged", () => {
  const html = read("checkout/upkeep-249.html");
  assert.match(html, /https:\/\/buy\.stripe\.com\/9B65kF0usar51OY5eFfMA02/);
});

test("this branch does not publish the portal from the Pages workflow", () => {
  const workflow = read(".github/workflows/deploy-pages.yml");
  assert.doesNotMatch(workflow, /portal/);
  assert.match(workflow, /cp -a assets checkout _site\//);
});

test("a pending score card never shows a digit", () => {
  const html = scoreCardHtml([]);
  assert.match(html, /Pending/);
  assert.doesNotMatch(html, /\d/);
  const partial = scoreCardHtml([
    { label: "Hours", status: "pass", weight: 1 },
    { label: "Photos", status: "unknown", weight: 1 },
  ]);
  assert.match(partial, /Pending/);
  assert.doesNotMatch(partial, /\d/);
});

test("the portal does not mention hardship pricing or social networks", () => {
  for (const file of [
    "portal/index.html",
    "portal/portal.js",
    "portal/lib/plans.js",
    "portal/lib/render.js",
    "portal/lib/grounded.js",
  ]) {
    const text = read(file);
    assert.doesNotMatch(text, /hardship program/i);
    assert.doesNotMatch(text, /\$65/);
    assert.doesNotMatch(text, /facebook|instagram|twitter|tiktok|linkedin/i);
  }
});
