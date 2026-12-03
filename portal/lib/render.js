import { visibilityScore } from "./score.js";
import { ASSISTANT_MONTHLY_LIMIT, PLANS, PLAN_ORDER, auditStatusLabel, planStatusLabel, primaryPlan } from "./plans.js";

export function renderApp(state) {
  return `<div class="app" data-route="${esc(state.route)}" data-tab="${esc(state.tab)}">
    ${header(state)}
    ${state.demo ? `<p class="demo-banner">Preview on this browser. No account is created and no payment is sent.</p>` : ""}
    ${state.notice ? `<p class="notice" role="status">${esc(state.notice)}</p>` : ""}
    ${state.error ? `<p class="error" role="alert">${esc(state.error)}</p>` : ""}
    <div class="workspace">
      ${state.route === "dashboard" ? dashboard(state) : state.route === "tiers" ? tiers(state) : signIn(state)}
    </div>
    ${state.route === "dashboard" ? tabbar(state) : ""}
  </div>`;
}

export function scoreCardHtml(checks) {
  const score = visibilityScore(checks);
  if (score == null) {
    const note = checks?.length
      ? "Some checks are stored, but at least one is not marked pass or fail yet. The score stays pending until they are."
      : "This number is calculated only from audit checks stored on your account. Nothing complete is stored yet, so there is no score.";
    return `<section class="score-card" aria-labelledby="score-label">
      <p class="eyebrow" id="score-label">Visibility score</p>
      <p class="score-value">Pending</p>
      <p class="score-note">${esc(note)}</p>
    </section>`;
  }
  const passed = checks.filter((check) => check.status === "pass").length;
  const failed = checks.filter((check) => check.status === "fail").length;
  return `<section class="score-card" aria-labelledby="score-label">
    <p class="eyebrow" id="score-label">Visibility score</p>
    <p class="score-value">${score}<span class="score-of">/100</span></p>
    <p class="score-note">From ${passed + failed} stored checks. ${passed} passed and ${failed} failed. This is not a ranking.</p>
  </section>`;
}

function header(state) {
  const signedIn = state.route === "dashboard" || state.route === "tiers";
  return `<header class="top">
    <a class="brand" href="../index.html"><span class="pin" aria-hidden="true"></span><span>AnswerPinned</span></a>
    <div class="top-actions">
      <button class="theme-btn" type="button" data-action="theme" aria-pressed="${state.theme === "dark" ? "true" : "false"}">${state.theme === "dark" ? "Light mode" : "Dark mode"}</button>
      ${signedIn ? `<button class="theme-btn" type="button" data-action="sign-out">Sign out</button>` : ""}
    </div>
  </header>`;
}

function signIn(state) {
  if (state.route === "check-email") {
    return `<section class="auth"><div class="card narrow">
      <p class="eyebrow">Check your email</p>
      <h1>Use the sign-in link</h1>
      <p class="lede">If an account can be created for ${esc(state.emailDraft)}, the link is on its way. It expires soon.</p>
      ${state.demo ? `<button class="btn btn-primary" type="button" data-action="demo-continue">Continue in this preview</button>
        <p class="fine">A live account would open the link from the email instead of this button.</p>` : `<p class="fine">Open the link on this phone. You can close this tab.</p>`}
      <button class="btn btn-quiet" type="button" data-action="back-signin">Use a different email</button>
    </div></section>`;
  }
  return `<section class="auth"><div class="card narrow">
    <p class="eyebrow">Client portal</p>
    <h1>Sign in</h1>
    <p class="lede">See your plan, your audit, and the files we send. Use the email you want on the account.</p>
    <form data-form="magic">
      <label for="email">Email</label>
      <input id="email" name="email" type="email" autocomplete="email" inputmode="email" required placeholder="you@yourbusiness.com" value="${esc(state.emailDraft)}">
      <label for="business">Business name <span class="optional">optional</span></label>
      <input id="business" name="business" type="text" autocomplete="organization" maxlength="160" placeholder="Harbor Hardware" value="${esc(state.businessDraft)}">
      <button class="btn btn-primary" type="submit" ${state.busy ? "disabled" : ""}>Email me a sign-in link</button>
    </form>
    <p class="or" role="separator"><span>or</span></p>
    <button class="btn btn-google" type="button" data-action="google" ${state.busy ? "disabled" : ""}>Continue with Google</button>
    <p class="fine">By continuing you agree we can email you about this account. Questions: <a href="mailto:hello@answerpinned.com">hello@answerpinned.com</a> · <a href="../privacy.html">Privacy</a></p>
  </div></section>`;
}

function tiers(state) {
  const pending = state.pendingTier ? PLANS[state.pendingTier] : null;
  return `<section class="panel-overview"><div class="inner">
    <p class="eyebrow">Step 2</p>
    <h1>Choose a tier</h1>
    <p class="lede">${esc(state.account?.businessName || state.account?.email || "Your account")} · you can start with the free audit and add a paid tier later.</p>
    <form class="business-row" data-form="business">
      <label for="biz">Business name</label>
      <div class="business-line">
        <input id="biz" name="business" type="text" maxlength="160" value="${esc(state.account?.businessName || "")}" placeholder="Your business">
        <button class="btn btn-quiet" type="submit">Save</button>
      </div>
    </form>
    <div class="tier-list">
      ${PLAN_ORDER.map((id) => tierCard(PLANS[id], state)).join("")}
    </div>
    ${pending ? confirmPay(pending, state) : ""}
  </div></section>`;
}

function tierCard(plan, state) {
  const owned = (state.account?.plans || []).find((item) => item.tier === plan.id && item.status === "active");
  return `<article class="card tier ${plan.id === "plus" ? "tier-plus" : ""}">
    <p class="eyebrow">${esc(plan.name)}</p>
    <p class="price">${esc(plan.priceLabel)}<small>${esc(plan.cadence)}</small></p>
    <p>${esc(plan.blurb)}</p>
    <ul>${plan.points.map((point) => `<li>${esc(point)}</li>`).join("")}</ul>
    ${plan.note ? `<p class="fine">${esc(plan.note)}</p>` : ""}
    <button class="btn btn-primary" type="button" data-action="pick-tier" data-tier="${esc(plan.id)}" ${state.busy ? "disabled" : ""}>${owned ? "On your account" : plan.mode === "none" ? "Start the free audit" : state.demo ? "Preview checkout" : "Continue to Stripe test checkout"}</button>
  </article>`;
}

function confirmPay(plan, state) {
  return `<section class="card pay-preview" aria-labelledby="pay-title">
    <p class="eyebrow">Preview payment</p>
    <h2 id="pay-title">${esc(plan.name)}</h2>
    <p class="price">${esc(plan.priceLabel)}<small>${esc(plan.cadence)}</small></p>
    <p>No card is collected in this preview. A live account would open Stripe Checkout in test mode, tied to this sign-in.</p>
    <div class="row-actions">
      <button class="btn btn-primary" type="button" data-action="confirm-pay" ${state.busy ? "disabled" : ""}>Mark this plan active in the preview</button>
      <button class="btn btn-quiet" type="button" data-action="cancel-pay">Back</button>
    </div>
  </section>`;
}

function dashboard(state) {
  const account = state.account || {};
  const plan = primaryPlan(account.plans);
  const published = plan ? PLANS[plan.tier] : null;
  return `${overview(state, account, plan, published)}
    ${requestsPanel(state, account)}
    ${assistantPanel(state, account)}`;
}

function overview(state, account, plan, published) {
  const others = (account.plans || []).filter((item) => !plan || item.tier !== plan.tier);
  return `<section class="panel panel-overview"><div class="inner">
    <p class="eyebrow">Your account</p>
    <h1>${esc(account.businessName || "Your account")}</h1>
    <p class="lede">${esc(account.email || "")}</p>
    ${scoreCardHtml(account.checks || [])}
    <div class="stat-grid">
      <article class="card">
        <p class="eyebrow">Plan</p>
        <h2>${published ? esc(published.name) : "None yet"}</h2>
        <p class="stat-price">${published ? `${esc(published.priceLabel)}${esc(published.cadence)}` : "Choose a tier"}</p>
        ${plan ? pill(plan.status) : ""}
        ${published ? `<p class="fine">${esc(published.blurb)}</p>` : `<p><a class="text-link" href="#/tiers">Choose a tier</a></p>`}
      </article>
      <article class="card">
        <p class="eyebrow">Audit</p>
        <h2>${esc(auditStatusLabel(account.audit?.status))}</h2>
        <p class="fine">${account.audit?.summary ? esc(account.audit.summary) : "No audit summary is stored yet. We don't fill this in with a guess."}</p>
      </article>
    </div>
    ${others.length ? `<ul class="other-plans">${others.map((item) => `<li>${esc(PLANS[item.tier]?.name || item.tier)} · ${esc(planStatusLabel(item.status))}</li>`).join("")}</ul>` : ""}
    ${checkList(account.checks || [])}
    <section class="block">
      <h2>Deliverables</h2>
      ${deliverableList(account.deliverables || [])}
    </section>
    <section class="block">
      <h2>Change requests</h2>
      ${(account.requests || []).length ? `<p>${esc(account.requests[account.requests.length - 1].body)}</p><p class="fine">${esc(account.requests[account.requests.length - 1].status)} · saved for a person to review. Open Requests for the full list.</p>` : `<p class="empty">None yet. Use Requests to send hours, a promo, or a listing fix.</p>`}
    </section>
    <p class="fine"><button class="text-btn" type="button" data-action="refresh">Refresh</button> · <a href="#/tiers">Add or change a tier</a> · <a href="mailto:hello@answerpinned.com">hello@answerpinned.com</a></p>
  </div></section>`;
}

function checkList(checks) {
  if (!checks.length) return "";
  return `<section class="block"><h2>Audit checks</h2><ul class="checks">${checks.map((check) =>
    `<li><span>${esc(check.label)}</span><span class="check-status">${esc(checkLabel(check.status))}</span></li>`
  ).join("")}</ul></section>`;
}

function deliverableList(items) {
  if (!items.length) {
    return `<p class="empty">No files or links yet. When AnswerPinned adds them, they show up here.</p>`;
  }
  return `<ul class="links">${items.map((item) => {
    const href = safeUrl(item.url);
    const title = esc(item.title);
    return `<li>${href ? `<a href="${esc(href)}" rel="noopener">${title}</a>` : title}<span class="fine">${esc(item.kind)}</span></li>`;
  }).join("")}</ul>`;
}

function requestsPanel(state, account) {
  const items = account.requests || [];
  return `<section class="panel panel-requests">
    <div class="scroll">
      <div class="inner">
        <p class="eyebrow">Requests</p>
        <h1>Ask for a change</h1>
        <p class="lede">Hours, a promo, a photo, or a listing that still looks wrong. This is saved for a person to review. It does not update Google by itself.</p>
        ${items.length ? `<ol class="request-list">${items.map((item) => `<li><p>${esc(item.body)}</p><p class="fine">${esc(item.status)} · ${esc(item.author_role)}</p></li>`).join("")}</ol>` : `<p class="empty">No requests stored yet.</p>`}
      </div>
    </div>
    <form class="composer" data-form="request">
      <label class="sr" for="request-body">Change request</label>
      <textarea id="request-body" name="body" rows="2" maxlength="4000" placeholder="Example: Saturday hours should be 9 to 2." required></textarea>
      <button class="btn btn-primary" type="submit" ${state.busy ? "disabled" : ""}>Save request</button>
    </form>
  </section>`;
}

function assistantPanel(state, account) {
  const messages = account.messages || [];
  const used = account.usage?.used || 0;
  const limit = account.usage?.limit || ASSISTANT_MONTHLY_LIMIT;
  return `<section class="panel panel-assistant">
    <div class="assistant-head">
      ${messages.length
        ? `<p class="eyebrow">Account assistant · ${used} of ${limit} this month</p>`
        : `<p class="eyebrow">Phase 1b · Account assistant</p>
           <h2>A rundown from your account only</h2>
           <p class="fine">It can use your plan, audit, deliverables, and requests. If something is not stored, it says so. ${used} of ${limit} messages used this month.</p>`}
    </div>
    <div class="scroll thread" tabindex="0">
      <div class="thread-inner">
        ${messages.length ? messages.map((message) => `<article class="bubble ${message.role === "user" ? "bubble-user" : "bubble-assistant"}">${esc(message.content)}</article>`).join("") : `<p class="empty">Ask for a rundown, or ask what is still pending.</p>`}
      </div>
    </div>
    <form class="composer" data-form="assistant">
      <button class="btn btn-quiet" type="button" data-action="rundown" ${state.busy ? "disabled" : ""}>Show my rundown</button>
      <div class="composer-line">
        <label class="sr" for="assistant-body">Question</label>
        <textarea id="assistant-body" name="message" rows="1" maxlength="2000" placeholder="Ask about your account"></textarea>
        <button class="btn btn-primary" type="submit" ${state.busy ? "disabled" : ""}>Send</button>
      </div>
    </form>
  </section>`;
}

function tabbar(state) {
  const tabs = [
    ["overview", "Overview"],
    ["requests", "Requests"],
    ["assistant", "Assistant"],
  ];
  return `<nav class="tabbar" aria-label="Portal sections">${tabs.map(([id, label]) =>
    `<button type="button" data-action="tab" data-tab="${id}" ${state.tab === id ? 'aria-current="page"' : ""}>${label}</button>`
  ).join("")}</nav>`;
}

function pill(status) {
  const kind = status === "active" ? "ok" : status === "past_due" || status === "canceled" ? "bad" : "wait";
  return `<p class="pill pill-${kind}">${esc(planStatusLabel(status))}</p>`;
}

function checkLabel(status) {
  if (status === "pass") return "Pass";
  if (status === "fail") return "Fail";
  return "Not checked yet";
}

export function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[char]));
}

export function safeUrl(value) {
  try {
    const url = new URL(String(value));
    if (url.protocol === "https:" || url.protocol === "http:") return url.href;
  } catch {
    return "";
  }
  return "";
}
