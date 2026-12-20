// AnswerPinned site script (v2 site system, Dec 2026)
// Header: one <nav>; the menu list is a native popover when the links do not fit, and an inline row when they do.
(function () {
  const header = document.querySelector("header.site"), list = document.getElementById("site-menu");
  if (!header || !list) return;
  const bar = header.querySelector(".bar"), btn = header.querySelector(".menu-btn");
  if (!HTMLElement.prototype.hasOwnProperty("popover")) { // old browsers: simple disclosure instead of a popover
    list.removeAttribute("popover"); list.hidden = true; btn.setAttribute("aria-expanded", "false");
    btn.addEventListener("click", () => { list.hidden = !list.hidden; btn.setAttribute("aria-expanded", String(!list.hidden)); });
    return;
  }
  let lastW = 0;
  function layout() {
    const w = bar.clientWidth, wide = header.classList.contains("is-wide");
    if (!wide && w <= lastW) return; // collapsed: only remeasure when the header grows
    lastW = w;
    const wasOpen = list.matches(":popover-open");
    header.classList.add("is-measuring", "is-wide");
    list.removeAttribute("popover");
    const fits = bar.scrollWidth <= bar.clientWidth + 1;
    header.classList.toggle("is-wide", fits);
    if (!fits) { list.setAttribute("popover", "auto"); if (wasOpen) list.showPopover(); }
    requestAnimationFrame(() => header.classList.remove("is-measuring"));
  }
  layout();
  if ("ResizeObserver" in window) { const ro = new ResizeObserver(layout); ro.observe(bar); ro.observe(list); }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { lastW = 0; layout(); });
  list.addEventListener("click", (e) => { if (e.target.closest("a") && list.matches(":popover-open")) list.hidePopover(); });
})();
// Slow reveal for content that starts below the fold (never hides what is already on screen; off for reduced motion).
function reveal() {
  if (!("IntersectionObserver" in window) || matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.classList.contains("lite")) return;
  const els = [...document.querySelectorAll("main section h2, main section .sub, main .card, main .hardship, main [data-rv]")]
    .filter((el) => el.getBoundingClientRect().top > innerHeight * 0.95 && !el.closest(".no-rv"));
  const io = new IntersectionObserver((entries) => entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } }), { rootMargin: "0px 0px -8% 0px" });
  els.forEach((el, i) => { el.classList.add("rv"); el.style.transitionDelay = (i % 3) * 90 + "ms"; io.observe(el); });
}
// FORM BACKEND: replace FORM_ENDPOINT with your Formspree (https://formspree.io/f/xxxx) or Tally endpoint before launch.
const FORM_ENDPOINT = "https://formspree.io/f/REPLACE_WITH_FORM_ID";
// BOOKING LINK: replace with your Cal.com event link (e.g. https://cal.com/answerpinned/10min).
// SUPABASE: public anon/publishable key, sent only to the intake-submit Edge Function (service role insert + rate limits).
const SB = { url: "https://yrwrfewnmltksyrdonmo.supabase.co", key: "sb_publishable_qzGU9EBsbqWqSasxmiTu_g_OsWviB9n", table: "intake_submissions" };
const BOOKING_URL = "https://cal.com/REPLACE_WITH_USERNAME/10min";
// PAYMENTS: plan buttons link to checkout/*.html. The pay button continues to signup.html,
// which requires the service agreement, then opens the existing Stripe Payment Link.

document.addEventListener("DOMContentLoaded", () => {
  const later = window.requestIdleCallback || ((f) => setTimeout(f, 200));
  addEventListener("load", () => later(reveal, { timeout: 1500 }), { once: true });
  // Until a booking link is set, "Book a call" buttons open an email to hello@answerpinned.com instead.
  const booking = BOOKING_URL.includes("REPLACE") ? "mailto:hello@answerpinned.com?subject=Free%2010-minute%20call" : BOOKING_URL;
  document.querySelectorAll("[data-booking]").forEach(a => a.href = booking);
  const y = document.getElementById("year"); if (y) y.textContent = new Date().getFullYear();

  document.querySelectorAll("#scan-form, #est-form").forEach(form => form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const msg = form.querySelector(".form-msg, #form-msg");
    if (!form.checkValidity()) { form.reportValidity(); return; }
    if (form.querySelector("[name=_gotcha]").value) return; // honeypot
    const consent = form.querySelector("input[name=consent_checkbox]"), phone = form.querySelector("input[name=phone]");
    if (consent.checked && !phone.value) { msg.textContent = "Please add a mobile number, or uncheck the call/text box."; msg.style.color = "#b02a2a"; return; }
    const data = new FormData(form);
    const scanFields = {}; data.forEach((v, k) => { if (typeof v === "string") scanFields[k] = v; });
    // Record exactly what the person agreed to, and when (proof of consent).
    data.set("sms_call_consent", consent.checked ? "YES - checked by user" : "NO");
    data.set("consent_text", form.querySelector("#consent-text, .consent-text").innerText.trim());
    data.set("submitted_at", new Date().toISOString());
    if (FORM_ENDPOINT.includes("REPLACE_WITH") && SB.url) {
      const obj = {}; data.forEach((v, k) => { if (k !== "_gotcha" && typeof v === "string") obj[k] = v.slice(0, 4000); });
      const ref = "AP-" + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase();
      const btn = form.querySelector("[type=submit]"); if (btn) btn.disabled = true;
      try {
        const r = await fetch(SB.url + "/functions/v1/intake-submit", { method: "POST", headers: { apikey: SB.key, Authorization: "Bearer " + SB.key, "Content-Type": "application/json" },
          body: JSON.stringify({ ref, kind: form.id === "est-form" ? "estimate" : "scan", business_name: String(data.get("business_name") || "").slice(0, 160), email: String(data.get("email") || "").slice(0, 254),
            phone: String(data.get("phone") || "").slice(0, 40) || null, payload: obj, hp: form.querySelector("[name=_gotcha]").value || null, user_agent: navigator.userAgent.slice(0, 400) }) });
        if (r.status === 429) { msg.textContent = "Please wait a bit and try again, or email hello@answerpinned.com."; msg.style.color = "#b02a2a"; if (btn) btn.disabled = false; return; }
        if (!r.ok) throw new Error(String(r.status));
        const out = await r.json().catch(() => ({}));
        const id = out.ref || ref;
        form.reset(); msg.textContent = "Thanks! Your free scan request is in (reference " + id + "). We'll email your results within 2 business days."; msg.style.color = "#0a6f65";
        if (form.id === "scan-form") form.dispatchEvent(new CustomEvent("ap:scan-saved", { bubbles: true, detail: { ref: id, fields: scanFields } }));
      } catch { msg.textContent = "Something went wrong. Please email hello@answerpinned.com instead."; msg.style.color = "#b02a2a"; }
      if (btn) btn.disabled = false; return;
    }
    if (FORM_ENDPOINT.includes("REPLACE_WITH")) {
      // No form backend yet: open a pre-filled email to hello@answerpinned.com so the request still reaches us.
      const lines = []; data.forEach((v, k) => { if (k !== "_gotcha" && k !== "consent_text" && v) lines.push(k + ": " + v); });
      window.location.href = "mailto:hello@answerpinned.com?subject=" + encodeURIComponent("Free scan request") + "&body=" + encodeURIComponent(lines.join("\n"));
      msg.textContent = "Your email app should open with your details filled in. Just press Send. If it doesn't, email hello@answerpinned.com."; msg.style.color = "#0a6f65"; return;
    }
    try {
      const r = await fetch(FORM_ENDPOINT, { method: "POST", body: data, headers: { Accept: "application/json" } });
      if (!r.ok) throw new Error();
      form.reset(); msg.textContent = "Thanks! Your free scan request is in. We'll email your results within 2 business days."; msg.style.color = "#0a6f65";
    } catch { msg.textContent = "Something went wrong. Please email hello@answerpinned.com instead."; msg.style.color = "#b02a2a"; }
  }));
});

// PAID_OPEN: the one flag for every paid call to action (Fix, Keep Pinned, Keep Pinned Plus, Starter Bundle).
// While false, those buttons point at the free audit (scan.html) and signup.html / intake.js never send anyone to Stripe.
// The Stripe buy.stripe.com URLs stay in assets/intake.js. To switch paid plans back on, set PAID_OPEN = true here
// (after the trade name is issued and the Stripe Payment Links are active again). That is the only change needed.
(function () {
  const PAID_OPEN = true;
  window.AP_PAID_OPEN = PAID_OPEN;
  if (!PAID_OPEN) return;
  document.querySelectorAll("[data-paid-cta]").forEach((a) => {
    if (a.dataset.openHref) a.setAttribute("href", a.dataset.openHref);
    if (a.dataset.openLabel) a.textContent = a.dataset.openLabel;
    if (a.dataset.openGate) { a.dataset.gate = a.dataset.openGate; a.setAttribute("aria-disabled", "true"); }
  });
  document.querySelectorAll("[data-paid-only]").forEach((el) => { el.hidden = false; });
  document.querySelectorAll("[data-closed-only]").forEach((el) => { el.hidden = true; });
})();
