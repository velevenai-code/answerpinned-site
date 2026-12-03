import { createDemoBackend, PortalError } from "./lib/demo.js";
import { createLiveBackend } from "./lib/live.js";
import { renderApp } from "./lib/render.js";

const app = document.querySelector("#app");
const config = resolveConfig(window.ANSWERPINNED_PORTAL_CONFIG || {});
const backend = config.demo ? createDemoBackend() : createLiveBackend(config);

const state = {
  route: "signin",
  tab: "overview",
  theme: currentTheme(),
  demo: config.demo,
  busy: false,
  error: "",
  notice: "",
  emailDraft: "",
  businessDraft: "",
  pendingTier: "",
  account: null,
};

document.addEventListener("click", onClick);
document.addEventListener("submit", onSubmit);
window.addEventListener("hashchange", () => {
  state.route = routeFromHash(Boolean(state.account));
  render();
});
bindViewport();

boot().catch((error) => {
  state.error = error instanceof PortalError ? error.message : "The portal could not open.";
  render();
});

async function boot() {
  const params = new URLSearchParams(location.search);
  if (params.get("checkout") === "success") {
    state.notice = "Stripe sent you back here. The plan turns active after the payment is confirmed. This page checks again for a few seconds.";
  } else if (params.get("checkout") === "cancel") {
    state.notice = "Checkout was canceled. You have not been charged.";
  }
  const signedIn = await backend.restore();
  if (signedIn) await refreshAccount();
  if (signedIn && params.get("checkout") === "success" && !config.demo) await pollPlan();
  state.route = routeFromHash(signedIn);
  render();
}

function render() {
  app.innerHTML = renderApp(state);
  const thread = app.querySelector(".thread");
  if (thread) thread.scrollTop = thread.scrollHeight;
}

async function onClick(event) {
  const button = event.target.closest("[data-action]");
  if (!button || !app.contains(button)) return;
  const action = button.dataset.action;
  try {
    if (action === "theme") {
      const next = currentTheme() === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      localStorage.setItem("ap-theme", next);
      state.theme = next;
      render();
      return;
    }
    if (action === "tab") {
      state.tab = button.dataset.tab;
      state.error = "";
      render();
      return;
    }
    if (action === "back-signin") {
      location.hash = "#/signin";
      return;
    }
    if (action === "google") {
      state.busy = true;
      state.error = "";
      render();
      if (config.demo) {
        await backend.signInWithGoogle();
        await refreshAccount();
        location.hash = state.account.plans.length ? "#/dashboard" : "#/tiers";
      } else {
        await backend.signInWithGoogle();
      }
      return;
    }
    if (action === "demo-continue") {
      await backend.continueDemo();
      await refreshAccount();
      location.hash = "#/tiers";
      return;
    }
    if (action === "sign-out") {
      await backend.signOut();
      state.account = null;
      state.pendingTier = "";
      location.hash = "#/signin";
      return;
    }
    if (action === "pick-tier") {
      await pickTier(button.dataset.tier);
      return;
    }
    if (action === "cancel-pay") {
      state.pendingTier = "";
      render();
      return;
    }
    if (action === "confirm-pay") {
      state.busy = true;
      render();
      await backend.simulatePayment(state.pendingTier);
      state.pendingTier = "";
      await refreshAccount();
      location.hash = "#/dashboard";
      return;
    }
    if (action === "rundown") {
      await ask("Give me a rundown of my audit, progress, work done, and next steps.");
      return;
    }
    if (action === "refresh") {
      await refreshAccount();
      render();
    }
  } catch (error) {
    state.error = error instanceof PortalError ? error.message : "That did not work. Email hello@answerpinned.com.";
    if (error instanceof PortalError && error.status === 401) {
      state.account = null;
      location.hash = "#/signin";
    }
  } finally {
    state.busy = false;
    render();
  }
}

async function onSubmit(event) {
  const form = event.target.closest("form");
  if (!form || !app.contains(form)) return;
  event.preventDefault();
  const data = new FormData(form);
  state.busy = true;
  state.error = "";
  try {
    if (form.dataset.form === "magic") {
      state.emailDraft = String(data.get("email") || "");
      state.businessDraft = String(data.get("business") || "");
      await backend.requestMagicLink(state.emailDraft, state.businessDraft);
      location.hash = "#/check-email";
      return;
    }
    if (form.dataset.form === "business") {
      await backend.saveBusiness(data.get("business"));
      await refreshAccount();
      state.notice = "Business name saved.";
    }
    if (form.dataset.form === "request") {
      await backend.addRequest(data.get("body"));
      await refreshAccount();
      state.notice = "Request saved for staff review.";
      state.tab = "requests";
    }
    if (form.dataset.form === "assistant") {
      await ask(data.get("message"));
      return;
    }
  } catch (error) {
    state.error = error instanceof PortalError ? error.message : "That did not work. Email hello@answerpinned.com.";
  } finally {
    state.busy = false;
    render();
  }
}

async function pickTier(tier) {
  if (tier === "audit") {
    state.busy = true;
    render();
    await backend.chooseAudit();
    await refreshAccount();
    location.hash = "#/dashboard";
    return;
  }
  if (config.demo) {
    state.pendingTier = tier;
    state.route = "tiers";
    render();
    return;
  }
  state.busy = true;
  state.notice = "Opening Stripe test checkout…";
  render();
  await backend.startCheckout(tier);
}

async function ask(message) {
  state.busy = true;
  state.tab = "assistant";
  state.error = "";
  render();
  const result = await backend.ask(message);
  await refreshAccount();
  if (result?.usage) state.account.usage = result.usage;
  state.tab = "assistant";
}

async function refreshAccount() {
  state.account = await backend.load();
}

async function pollPlan() {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    await refreshAccount();
    if ((state.account.plans || []).some((plan) => plan.status === "active" && plan.tier !== "audit")) {
      state.notice = "Payment confirmed. Your plan is active.";
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  state.notice = "Payment is still being confirmed. Refresh in a minute, or email hello@answerpinned.com if it stays pending.";
}

function routeFromHash(signedIn) {
  const hash = location.hash.replace(/^#\/?/, "");
  if (!signedIn) return hash === "check-email" ? "check-email" : "signin";
  if (hash.startsWith("tiers")) return "tiers";
  if (hash.startsWith("assistant")) {
    state.tab = "assistant";
    return "dashboard";
  }
  if (hash.startsWith("requests")) {
    state.tab = "requests";
    return "dashboard";
  }
  return "dashboard";
}

function resolveConfig(raw) {
  const hasKeys = Boolean(raw.supabaseUrl && raw.supabaseAnonKey);
  const forceDemo = new URLSearchParams(location.search).get("demo") === "1";
  const demo = forceDemo || raw.demo !== false || !hasKeys;
  return {
    demo,
    supabaseUrl: String(raw.supabaseUrl || "").replace(/\/$/, ""),
    supabaseAnonKey: String(raw.supabaseAnonKey || ""),
    stripePublishableKey: String(raw.stripePublishableKey || ""),
  };
}

function currentTheme() {
  const chosen = document.documentElement.getAttribute("data-theme");
  if (chosen === "light" || chosen === "dark") return chosen;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function bindViewport() {
  const apply = () => {
    const height = window.visualViewport ? window.visualViewport.height : window.innerHeight;
    document.documentElement.style.setProperty("--vv-height", `${Math.round(height)}px`);
  };
  apply();
  window.visualViewport?.addEventListener("resize", apply);
  window.visualViewport?.addEventListener("scroll", apply);
  window.addEventListener("resize", apply);
}
