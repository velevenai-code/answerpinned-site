// Browser-only preview. Nothing is sent to Supabase or Stripe.

import { ASSISTANT_MONTHLY_LIMIT } from "./plans.js";
import { answerFromContext, buildAccountContext } from "./grounded.js";

export class PortalError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

export function browserStore() {
  const key = "ap-portal-demo-v1";
  return {
    read() {
      try {
        return JSON.parse(localStorage.getItem(key) || "null");
      } catch {
        return null;
      }
    },
    write(value) {
      localStorage.setItem(key, JSON.stringify(value));
    },
  };
}

export function createDemoBackend(store = browserStore()) {
  function read() {
    const saved = store.read();
    if (!saved || typeof saved !== "object") return blank();
    return { ...blank(), ...saved, users: saved.users || {} };
  }
  function write(state) {
    store.write(state);
  }
  function user() {
    const state = read();
    if (!state.current) return null;
    return state.users[state.current] || null;
  }
  function updateUser(email, recipe) {
    const state = read();
    const current = state.users[email] || blankUser(email, state.businessDraft || "");
    state.users[email] = recipe(current);
    state.current = email;
    write(state);
    return state.users[email];
  }

  return {
    mode: "demo",
    async restore() {
      return Boolean(user());
    },
    async requestMagicLink(email, businessName) {
      const clean = normalizeEmail(email);
      const state = read();
      state.pendingEmail = clean;
      state.businessDraft = businessName || "";
      write(state);
    },
    async continueDemo() {
      const state = read();
      const email = normalizeEmail(state.pendingEmail || "");
      if (!state.users[email]) state.users[email] = blankUser(email, state.businessDraft || "");
      else if (state.businessDraft) state.users[email].businessName = state.businessDraft;
      state.current = email;
      state.pendingEmail = "";
      write(state);
    },
    async signInWithGoogle() {
      const email = "preview.client@example.com";
      const state = read();
      if (!state.users[email]) state.users[email] = blankUser(email, "Preview Business");
      state.current = email;
      write(state);
    },
    async signOut() {
      const state = read();
      state.current = null;
      write(state);
    },
    async load() {
      const account = user();
      if (!account) throw new PortalError("Sign in again.", 401);
      resetUsageIfNewMonth(account);
      writeCurrent(store, account);
      return snapshot(account);
    },
    async saveBusiness(name) {
      const account = requireUser(user);
      account.businessName = String(name || "").trim().slice(0, 160);
      writeCurrent(store, account);
    },
    async chooseAudit() {
      const account = requireUser(user);
      upsertPlan(account, "audit", "active");
      writeCurrent(store, account);
    },
    async simulatePayment(tier) {
      if (!["fix", "keep", "plus"].includes(tier)) throw new PortalError("Choose a paid tier.");
      const account = requireUser(user);
      upsertPlan(account, tier, "active");
      writeCurrent(store, account);
    },
    async addRequest(body) {
      const text = String(body || "").trim();
      if (!text) throw new PortalError("Write the change you want first.");
      if (text.length > 4000) throw new PortalError("Keep the request under 4,000 characters.");
      const account = requireUser(user);
      account.requests.push({
        body: text,
        author_role: "client",
        status: "open",
        createdAt: new Date().toISOString(),
      });
      writeCurrent(store, account);
    },
    async ask(message) {
      const text = String(message || "").trim();
      if (!text) throw new PortalError("Type a question first.");
      const account = requireUser(user);
      resetUsageIfNewMonth(account);
      if (account.usage.count >= ASSISTANT_MONTHLY_LIMIT) {
        throw new PortalError(
          `You've used ${account.usage.count} of ${ASSISTANT_MONTHLY_LIMIT} assistant messages this month. Email hello@answerpinned.com if you need a person.`,
          429,
        );
      }
      const reply = answerFromContext(text, buildAccountContext(account));
      account.messages.push({ role: "user", content: text, createdAt: new Date().toISOString() });
      account.messages.push({ role: "assistant", content: reply, createdAt: new Date().toISOString() });
      account.usage.count += 1;
      writeCurrent(store, account);
      return {
        reply,
        usage: { used: account.usage.count, limit: ASSISTANT_MONTHLY_LIMIT, period: account.usage.period },
      };
    },
  };
}

function requireUser(getUser) {
  const account = getUser();
  if (!account) throw new PortalError("Sign in again.", 401);
  return account;
}

function writeCurrent(store, account) {
  const saved = store.read();
  const state = saved && typeof saved === "object"
    ? saved
    : { current: null, pendingEmail: "", businessDraft: "", users: {} };
  if (!state.users) state.users = {};
  state.users[account.email] = account;
  state.current = account.email;
  store.write(state);
}

function snapshot(account) {
  return {
    email: account.email,
    businessName: account.businessName,
    plans: account.plans,
    audit: account.audit,
    checks: account.checks,
    deliverables: account.deliverables,
    requests: account.requests,
    messages: account.messages,
    usage: {
      used: account.usage.count,
      limit: ASSISTANT_MONTHLY_LIMIT,
      period: account.usage.period,
    },
  };
}

function upsertPlan(account, tier, status) {
  const existing = account.plans.find((plan) => plan.tier === tier);
  if (existing) {
    existing.status = status;
    return;
  }
  account.plans.push({ tier, status, createdAt: new Date().toISOString() });
}

function blank() {
  return { current: null, pendingEmail: "", businessDraft: "", users: {} };
}

function blankUser(email, businessName) {
  return {
    email,
    businessName: businessName || "",
    plans: [],
    audit: { status: "pending", summary: null },
    checks: [],
    deliverables: [],
    requests: [],
    messages: [],
    usage: { period: monthKey(), count: 0 },
  };
}

function resetUsageIfNewMonth(account) {
  const period = monthKey();
  if (account.usage.period !== period) {
    account.usage.period = period;
    account.usage.count = 0;
  }
}

function monthKey() {
  return new Date().toISOString().slice(0, 7);
}

function normalizeEmail(email) {
  const clean = String(email || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
    throw new PortalError("Enter a valid email address.");
  }
  return clean;
}
