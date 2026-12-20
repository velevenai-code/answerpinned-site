// scan.html: after a free scan request is saved, show Buy Now options that carry the customer's details and scan reference to signup.html.
(function () {
  var form = document.getElementById("scan-form"), panel = document.getElementById("scan-next");
  if (!form || !panel) return;
  var KEEP = ["business_name", "email", "website", "city", "phone", "trade"];
  form.addEventListener("ap:scan-saved", function (e) {
    var ref = String((e.detail && e.detail.ref) || "").slice(0, 40);
    var f = (e.detail && e.detail.fields) || {};
    var q = new URLSearchParams();
    KEEP.forEach(function (k) { var v = String(f[k] || "").trim(); if (v) q.set(k, v.slice(0, 200)); });
    if (/^AP-[A-Z0-9]{6,20}$/.test(ref)) q.set("scan_ref", ref);
    var qs = q.toString();
    panel.querySelectorAll("[data-scan-plan]").forEach(function (a) {
      var plan = a.getAttribute("data-scan-plan");
      var paidOpen = window.AP_PAID_OPEN === true;
      a.setAttribute("href", paidOpen ? "signup.html?plan=" + plan + (qs ? "&" + qs : "") : "catalog.html");
      if (!paidOpen) a.textContent = "See all services & prices";
    });
    var refEl = document.getElementById("scan-next-ref");
    if (refEl) refEl.textContent = ref;
    panel.hidden = false;
    panel.setAttribute("tabindex", "-1");
    panel.focus({ preventScroll: true });
    panel.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  });
})();
