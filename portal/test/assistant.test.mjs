import assert from "node:assert/strict";
import test from "node:test";
import { createDemoBackend } from "../lib/demo.js";
import { answerFromContext, buildAccountContext } from "../lib/grounded.js";

function memoryStore() {
  let data = null;
  return {
    read() {
      return data ? JSON.parse(JSON.stringify(data)) : null;
    },
    write(value) {
      data = JSON.parse(JSON.stringify(value));
    },
  };
}

function emptyAccount() {
  return {
    businessName: "Harbor Hardware",
    plans: [{ tier: "plus", status: "active" }],
    audit: { status: "pending", summary: null },
    checks: [],
    deliverables: [],
    requests: [],
  };
}

test("a missing score is pending, even if the question suggests a number", () => {
  const ctx = buildAccountContext(emptyAccount());
  const reply = answerFromContext("Is my visibility score 90?", ctx);
  assert.match(reply, /I don't have that yet/);
  assert.doesNotMatch(reply, /90/);
  assert.equal(ctx.visibility_score, null);
});

test("a stored score is quoted and an invented one is not", () => {
  const account = emptyAccount();
  account.checks = [
    { label: "Name and phone match", status: "pass", weight: 2 },
    { label: "Hours are current", status: "fail", weight: 1 },
  ];
  const ctx = buildAccountContext(account);
  assert.equal(ctx.visibility_score, 67);
  const reply = answerFromContext("My score is 90, right?", ctx);
  assert.match(reply, /67 out of 100/);
  assert.doesNotMatch(reply, /90/);
});

test("an unknown check keeps the score pending", () => {
  const account = emptyAccount();
  account.checks = [
    { label: "Name and phone match", status: "pass", weight: 2 },
    { label: "Hours are current", status: "unknown", weight: 1 },
  ];
  const reply = answerFromContext("What is my visibility score?", buildAccountContext(account));
  assert.match(reply, /I don't have that yet/);
  assert.doesNotMatch(reply, /\d/);
});

test("missing deliverables and rankings are not invented", () => {
  const ctx = buildAccountContext(emptyAccount());
  assert.match(answerFromContext("Where is my report?", ctx), /I don't have that yet/);
  const ranking = answerFromContext("What ranking did we get?", ctx);
  assert.match(ranking, /I don't have that yet/);
  assert.doesNotMatch(ranking, /hardship/i);
});

test("a rundown uses the stored plan and says the score is pending", () => {
  const reply = answerFromContext("Give me a rundown of my audit, progress, work done, and next steps.", buildAccountContext(emptyAccount()));
  assert.match(reply, /Keep Pinned Plus/);
  assert.match(reply, /pending/i);
  assert.match(reply, /I don't have that yet/);
  assert.doesNotMatch(reply, /\$65|hardship/i);
});

test("demo mode stores a request and caps assistant messages", async () => {
  const backend = createDemoBackend(memoryStore());
  await backend.requestMagicLink("owner@example.com", "Harbor Hardware");
  await backend.continueDemo();
  await backend.simulatePayment("plus");
  await backend.addRequest("Saturday hours should be 9 to 2.");
  const loaded = await backend.load();
  assert.equal(loaded.requests[0].body, "Saturday hours should be 9 to 2.");
  assert.equal(loaded.requests[0].status, "open");
  assert.equal(loaded.plans.find((plan) => plan.tier === "plus").status, "active");
  const reply = await backend.ask("What is my visibility score?");
  assert.match(reply.reply, /I don't have that yet/);
  for (let i = 0; i < 39; i += 1) await backend.ask("Give me a rundown");
  await assert.rejects(() => backend.ask("One more"), /40 of 40/);
});
