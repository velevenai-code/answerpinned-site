// AnswerPinned site script
// FORM BACKEND: replace FORM_ENDPOINT with your Formspree (https://formspree.io/f/xxxx) or Tally endpoint before launch.
const FORM_ENDPOINT = "https://formspree.io/f/REPLACE_WITH_FORM_ID";
// BOOKING LINK: replace with your Cal.com event link (e.g. https://cal.com/answerpinned/10min).
const BOOKING_URL = "https://cal.com/REPLACE_WITH_USERNAME/10min";
// PAYMENTS: plan buttons link to checkout/*.html. The pay button continues to signup.html,
// which requires the service agreement, then opens the existing Stripe Payment Link.

document.addEventListener("DOMContentLoaded", () => {
  const btn = document.querySelector(".menu-btn"), nav = document.querySelector("nav");
  if (btn) { btn.setAttribute("aria-expanded", "false"); btn.addEventListener("click", () => btn.setAttribute("aria-expanded", nav.classList.toggle("open") ? "true" : "false")); }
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
    // Record exactly what the person agreed to, and when (proof of consent).
    data.set("sms_call_consent", consent.checked ? "YES - checked by user" : "NO");
    data.set("consent_text", form.querySelector("#consent-text, .consent-text").innerText.trim());
    data.set("submitted_at", new Date().toISOString());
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
