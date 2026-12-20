/* AnswerPinned intake form. Saves the client record to Supabase and, when configured, to the Apps Script endpoint (Drive/Sheets), then sends the client to Stripe. */
(function () {
  "use strict";
  var CFG = window.AP_INTAKE || {};
  var VERSION = CFG.agreementVersion || "v1";
  var AGREE_TEXT = "I agree to the AnswerPinned Client Service Agreement. I authorize AnswerPinned (hello@answerpinned.com) to manage my Google Business Profile as described above, and I understand that I remain the owner and can remove access at any time.";
  var STRIPE = {
    fix: { url: "https://buy.stripe.com/fZu8wR0us42HctC7mNfMA00", name: "Google Listing Fix ($260 one time)" },
    shop: { url: "https://buy.stripe.com/fZu9AV2CAeHl8dm8qRfMA01", name: "Keep Pinned ($99/month)" },
    growing: { url: "https://buy.stripe.com/9B65kF0usar51OY5eFfMA02", name: "Keep Pinned Plus ($249/month)" },
    // Stripe Payment Links. They are only used when window.AP_PAID_OPEN is true (flag in assets/site.js). Bundle links are INACTIVE in Stripe until launch.
    bundle: { url: "https://buy.stripe.com/dRm28ta52czd65eePffMA04", name: "Starter Bundle ($499 one time)" },
    bundlecare: { url: "https://buy.stripe.com/6oU9AV6SQ1Uzalu22tfMA05?prefilled_promo_code=STARTER49", name: "Starter Bundle upkeep ($49/month for 12 months, then $118/month)" }
  };
  var PAID_OPEN = window.AP_PAID_OPEN === true;
  var WEBSITE = { name: "Website build (price confirmed on intake)" };
  var PLAN_ALIASES = { website: "website", build: "website" };
  if (PAID_OPEN) { PLAN_ALIASES.fix = "fix"; PLAN_ALIASES["260"] = "fix"; PLAN_ALIASES.shop = "shop"; PLAN_ALIASES.small = "shop"; PLAN_ALIASES["99"] = "shop"; PLAN_ALIASES.growing = "growing"; PLAN_ALIASES["249"] = "growing"; }
  if (PAID_OPEN) { PLAN_ALIASES.bundle = "bundle"; PLAN_ALIASES["499"] = "bundle"; PLAN_ALIASES.bundlecare = "bundlecare"; PLAN_ALIASES["118"] = "bundlecare"; }
  var BUILD_ALIASES = { starter: "Starter, quoted at $850", starter3da: "Starter with 3D accent add-on, quoted at $1,100", standard: "Standard, quoted at $1,650", standard3da: "Standard with 3D accent add-on, quoted at $1,900", accent: "Standard with 3D accent add-on, quoted at $1,900", standard3d: "Standard with 3D hero add-on, quoted at $2,350", hero: "Standard with 3D hero add-on, quoted at $2,350", "3d-hero": "Standard with 3D hero add-on, quoted at $2,350", "3d": "Interactive 3D Website, quoted at $2,950", interactive: "Interactive 3D Website, quoted at $2,950", interactive3d: "Interactive 3D Website, quoted at $2,950", care: "Site Care, $29/month", unsure: "Not sure yet" };
  var DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  var CATS = [["exterior", "Exterior"], ["interior", "Interior"], ["team", "Team"], ["products", "Products"], ["jobs", "Jobs and projects"]];
  var MAX_PHOTOS = 20, MIN_SIDE = 720, MAX_EDGE = 2400, MAX_FILE_BYTES = 9 * 1024 * 1024;

  var $ = function (id) { return document.getElementById(id); };
  var form = $("intake");
  if (!form) return;
  var openedAt = Date.now();
  var cities = [];
  var photos = []; // {cat, name, blob, url, id}
  var logo = null;
  var seq = 0;

  /* ---------- plan from URL ---------- */
  function selectedPlan() {
    var el = form.querySelector("input[name=plan]:checked");
    return el ? el.value : "";
  }
  function paintPlan() {
    var website = selectedPlan() === "website";
    var choice = $("website-choice");
    if (choice) choice.hidden = !website;
    if (submit) submit.textContent = website ? "Request a build" : "Continue to secure checkout";
  }
  if (!PAID_OPEN) form.querySelectorAll("input[name=plan]").forEach(function (r) { if (r.value !== "website") r.checked = false; }); // drop any autofill-restored paid choice
  (function () {
    var params = new URLSearchParams(location.search);
    var key = PLAN_ALIASES[(params.get("plan") || "").toLowerCase()];
    if (key) form.querySelector('input[name=plan][value=' + key + ']').checked = true;
    var build = BUILD_ALIASES[(params.get("build") || "").toLowerCase()];
    if (build && $("website_build")) $("website_build").value = build;
  })();
  /* ---------- details carried from the free scan (scan.html Buy Now) ---------- */
  var SCAN_REF = "";
  (function () {
    var params = new URLSearchParams(location.search);
    function fill(name, value, max) {
      var el = form.elements[name];
      value = String(value || "").trim().slice(0, max || 200);
      if (el && value && !el.value) el.value = value;
    }
    fill("business_name", params.get("business_name"), 160);
    var email = String(params.get("email") || "").trim();
    if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fill("email", email, 254);
    var site = String(params.get("website") || "").trim();
    if (/^https?:\/\/[^\s]+$/i.test(site)) fill("website", site, 300);
    fill("contact_phone", params.get("phone"), 40);
    fill("category", params.get("trade"), 80);
    var city = String(params.get("city") || "").trim();
    if (city) {
      var parts = city.split(",");
      fill("city", parts[0], 80);
      if (parts.length > 1) fill("state", parts.slice(1).join(",").trim(), 30);
    }
    var ref = String(params.get("scan_ref") || params.get("audit_id") || "").trim().toUpperCase();
    if (/^AP-[A-Z0-9]{6,20}$/.test(ref)) SCAN_REF = ref;
  })();
  form.querySelectorAll("input[name=plan]").forEach(function (radio) { radio.addEventListener("change", paintPlan); });

  /* ---------- hours ---------- */
  var hoursEl = $("hours");
  DAYS.forEach(function (d, i) {
    var row = document.createElement("div");
    row.className = "hr"; row.dataset.day = d;
    row.innerHTML = '<span class="day">' + d + '</span>' +
      '<input type="time" aria-label="' + d + ' opens" data-k="open">' +
      '<input type="time" aria-label="' + d + ' closes" data-k="close">' +
      '<label class="closed"><input type="checkbox" data-k="closed"> Closed</label>';
    hoursEl.appendChild(row);
  });
  hoursEl.addEventListener("change", function (e) {
    var row = e.target.closest(".hr"); if (!row) return;
    var closed = row.querySelector('[data-k=closed]').checked;
    row.classList.toggle("is-closed", closed);
    row.querySelectorAll('input[type=time]').forEach(function (t) { t.disabled = closed; });
  });
  $("copy-mon").addEventListener("click", function () {
    var rows = hoursEl.querySelectorAll(".hr"), m = rows[0];
    var o = m.querySelector('[data-k=open]').value, c = m.querySelector('[data-k=close]').value, cl = m.querySelector('[data-k=closed]').checked;
    rows.forEach(function (r, i) {
      if (!i) return;
      r.querySelector('[data-k=open]').value = o; r.querySelector('[data-k=close]').value = c;
      r.querySelector('[data-k=closed]').checked = cl;
      r.querySelector('[data-k=closed]').dispatchEvent(new Event("change", { bubbles: true }));
    });
  });
  function readHours() {
    return Array.prototype.map.call(hoursEl.querySelectorAll(".hr"), function (r) {
      var closed = r.querySelector('[data-k=closed]').checked;
      return { day: r.dataset.day, closed: closed, open: closed ? "" : r.querySelector('[data-k=open]').value, close: closed ? "" : r.querySelector('[data-k=close]').value };
    });
  }

  /* ---------- cities ---------- */
  function renderCities() {
    var box = $("city-chips"); box.innerHTML = "";
    cities.forEach(function (c, i) {
      var s = document.createElement("span"); s.className = "chip"; s.textContent = c + " ";
      var b = document.createElement("button"); b.type = "button"; b.setAttribute("aria-label", "Remove " + c); b.textContent = "×";
      b.addEventListener("click", function () { cities.splice(i, 1); renderCities(); });
      s.appendChild(b); box.appendChild(s);
    });
  }
  function addCity() {
    var inp = $("city-input");
    inp.value.split(/[,;\n]/).forEach(function (v) {
      v = v.trim().replace(/\s+/g, " ");
      if (v && !cities.some(function (c) { return c.toLowerCase() === v.toLowerCase(); }) && cities.length < 60) cities.push(v);
    });
    inp.value = ""; renderCities(); $("e-cities").textContent = "";
  }
  $("city-add").addEventListener("click", addCity);
  $("city-input").addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); addCity(); } });
  $("city-input").addEventListener("blur", function () { if ($("city-input").value.trim()) addCity(); });

  /* ---------- images ---------- */
  function loadImage(file) {
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () { res({ img: img, url: url }); };
      img.onerror = function () { URL.revokeObjectURL(url); rej(new Error("unreadable")); };
      img.src = url;
    });
  }
  function toBlob(canvas, type, q) { return new Promise(function (res) { canvas.toBlob(res, type, q); }); }
  // Validates type and size, then downsizes very large images so uploads stay fast. Returns {blob, w, h}.
  async function prepare(file, isLogo) {
    if (!/^image\/(jpeg|png)$/.test(file.type)) throw new Error("only JPG or PNG");
    var li = await loadImage(file), img = li.img, w = img.naturalWidth, h = img.naturalHeight;
    URL.revokeObjectURL(li.url);
    if (!isLogo && (w < MIN_SIDE || h < MIN_SIDE)) throw new Error("smaller than " + MIN_SIDE + "×" + MIN_SIDE);
    var scale = Math.min(1, MAX_EDGE / Math.max(w, h));
    var blob = file;
    if (scale < 1 || file.size > 3 * 1024 * 1024) {
      var s = scale < 1 ? scale : Math.min(1, 0.7);
      var c = document.createElement("canvas"); c.width = Math.round(w * s); c.height = Math.round(h * s);
      var ctx = c.getContext("2d");
      if (file.type === "image/jpeg") { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height); }
      ctx.drawImage(img, 0, 0, c.width, c.height);
      var out = await toBlob(c, file.type === "image/png" && isLogo ? "image/png" : "image/jpeg", 0.88);
      if (out && out.size < file.size) { blob = out; }
    }
    if (blob.size > MAX_FILE_BYTES) throw new Error("file is too large");
    return { blob: blob, w: w, h: h };
  }
  function extFor(blob) { return blob.type === "image/png" ? "png" : "jpg"; }

  function renderPhotos() {
    var box = $("photo-thumbs"); box.innerHTML = "";
    photos.forEach(function (p) {
      var d = document.createElement("div"); d.className = "thumb";
      var im = document.createElement("img"); im.src = p.url; im.alt = p.cat + " photo";
      var b = document.createElement("button"); b.type = "button"; b.textContent = "×"; b.setAttribute("aria-label", "Remove photo");
      b.addEventListener("click", function () { URL.revokeObjectURL(p.url); photos = photos.filter(function (x) { return x !== p; }); renderPhotos(); });
      var e = document.createElement("em"); e.textContent = p.cat;
      d.appendChild(im); d.appendChild(b); d.appendChild(e); box.appendChild(d);
    });
    var n = photos.length, c = $("photo-count");
    c.textContent = n + " of " + MAX_PHOTOS + " photos"; c.classList.toggle("ok", n >= 10);
  }
  var dropsEl = $("photo-drops");
  CATS.forEach(function (c) {
    var d = document.createElement("div"); d.className = "drop";
    d.innerHTML = '<div class="t">' + c[1] + ' <small>Add one or more</small></div><label class="btn line small" style="margin:0" for="ph-' + c[0] + '">Add ' + c[1].toLowerCase() + ' photos</label><input type="file" id="ph-' + c[0] + '" accept="image/jpeg,image/png" multiple>';
    dropsEl.appendChild(d);
    d.querySelector("input").addEventListener("change", async function (e) {
      var files = Array.prototype.slice.call(e.target.files); e.target.value = "";
      var errs = [];
      for (var i = 0; i < files.length; i++) {
        if (photos.length >= MAX_PHOTOS) { errs.push("Only " + MAX_PHOTOS + " photos fit, so the rest were skipped."); break; }
        try {
          var r = await prepare(files[i], false);
          photos.push({ cat: c[0], name: files[i].name, blob: r.blob, url: URL.createObjectURL(r.blob), id: ++seq });
        } catch (err) { errs.push(files[i].name + ": " + err.message); }
      }
      $("e-photos").textContent = errs.join(" "); renderPhotos();
    });
  });
  $("logo-file").addEventListener("change", async function (e) {
    var f = e.target.files[0]; e.target.value = ""; if (!f) return;
    try {
      var r = await prepare(f, true);
      if (logo) URL.revokeObjectURL(logo.url);
      logo = { name: f.name, blob: r.blob, url: URL.createObjectURL(r.blob) };
      var box = $("logo-thumb"); box.innerHTML = "";
      var d = document.createElement("div"); d.className = "thumb";
      d.innerHTML = '<img alt="Logo preview"><em>logo</em>'; d.querySelector("img").src = logo.url;
      var b = document.createElement("button"); b.type = "button"; b.textContent = "×"; b.setAttribute("aria-label", "Remove logo");
      b.addEventListener("click", function () { URL.revokeObjectURL(logo.url); logo = null; box.innerHTML = ""; });
      d.appendChild(b); box.appendChild(d);
    } catch (err) { $("logo-thumb").innerHTML = '<div class="errs">' + f.name + ": " + err.message + "</div>"; }
  });

  /* ---------- agreement gate ---------- */
  var agree = $("agree"), submit = $("submit");
  var renew = $("renew"), SUBS = { shop: "$99", growing: "$249", bundlecare: "$118" };
  function needsRenew() { return !!SUBS[selectedPlan()]; }
  function ok() { return agree.checked && (!needsRenew() || (renew && renew.checked)); }
  function gate() {
    var r = $("rosca"), sub = needsRenew();
    if (r) { r.hidden = !sub; if (sub) {
      var p = SUBS[selectedPlan()];
      if (selectedPlan() === "bundlecare") {
        $("rosca-text").innerHTML = "<strong>Monthly subscription.</strong> $49/month for your first 12 months, then it renews automatically at $118/month until you cancel. Any applicable taxes are shown at checkout. Cancel anytime online through the Stripe billing link in your receipt, or by emailing <a href=\"mailto:hello@answerpinned.com?subject=Cancel%20my%20subscription\">hello@answerpinned.com</a>. Billing ends at the end of the current billing period, with no refund for the remaining time. <a href=\"terms.html#starter-bundle\" target=\"_blank\" rel=\"noopener\">Starter Bundle terms</a>.";
        $("renew-text").textContent = "Optional upkeep is $49/month for 12 months, then it renews automatically at $118/month until I cancel. I can cancel at any time during or after the 12 months; I am not locked in for 12 months. Cancel in the Stripe billing portal or by emailing hello@answerpinned.com. Cancellation takes effect at the end of the current monthly period; I won't get a partial-month refund."; }
      else {
      $("rosca-text").innerHTML = "<strong>Monthly subscription.</strong> " + p + "/month. Any applicable taxes are shown at checkout. Billed at checkout and then every month on the same date. It renews automatically until you cancel. Cancel anytime online through the Stripe billing link in your receipt, or by emailing <a href=\"mailto:hello@answerpinned.com?subject=Cancel%20my%20subscription\">hello@answerpinned.com</a>. Cancelling stops the next renewal and we confirm it by email. <a href=\"terms.html#cancel\" target=\"_blank\" rel=\"noopener\">How to cancel</a>.";
      $("renew-text").textContent = "I understand this plan renews automatically every month at " + p + " (any applicable taxes are shown at checkout) until I cancel, and I know how to cancel."; } } }
    submit.disabled = !ok(); $("submit-hint").style.display = ok() ? "none" : "";
    $("submit-hint").textContent = agree.checked ? "Tick the renewal box to continue." : "Tick the agreement box to continue.";
  }
  agree.addEventListener("change", gate); if (renew) renew.addEventListener("change", gate);
  [].forEach.call(document.querySelectorAll('input[name="plan"]'), function (x) { x.addEventListener("change", gate); });
  gate(); paintPlan();

  /* ---------- validation ---------- */
  function validate() {
    var bad = null, msgs = [];
    ["e-plan", "e-cities", "e-hours", "e-photos"].forEach(function (id) { $(id).textContent = ""; });
    if (!form.querySelector("input[name=plan]:checked")) { $("e-plan").textContent = "Please choose a plan."; bad = bad || $("s-plan"); }
    var req = form.querySelectorAll("input[required], textarea[required]");
    for (var i = 0; i < req.length; i++) { if (!req[i].checkValidity() || !req[i].value.trim()) { bad = bad || req[i]; break; } }
    var web = $("website"); if (web.value && !web.checkValidity()) bad = bad || web;
    if ($("city-input").value.trim()) addCity();
    if (!cities.length) { $("e-cities").textContent = "Add at least one city you serve."; bad = bad || $("e-cities"); }
    var hrs = readHours();
    var incomplete = hrs.filter(function (h) { return !h.closed && (!h.open || !h.close); });
    if (incomplete.length) { $("e-hours").textContent = "Set open and close times for " + incomplete.map(function (h) { return h.day; }).join(", ") + ", or tick Closed."; bad = bad || $("e-hours"); }
    if (hrs.every(function (h) { return h.closed; })) { $("e-hours").textContent = "Every day is marked Closed. Please set at least one open day."; bad = bad || $("e-hours"); }
    return bad;
  }

  /* ---------- transport ---------- */
  function clip(s, n) { return String(s == null ? "" : s).slice(0, n); }
  var AS_CREATE_MS = 20000, AS_FILE_MS = 15000, AS_FINISH_MS = 12000, SB_MS = 12000, AFTER_CREATE_MS = 20000;
  function hasEndpoint() { return !!(CFG.endpoint); }
  function hasSupabase() { return !!(CFG.supabase && CFG.supabase.url); }

  // Wait up to ms, but do not abort the underlying request so a slow backend can still finish.
  function timeoutOf(promise, ms, label) {
    return new Promise(function (resolve, reject) {
      var settled = false;
      var t = setTimeout(function () {
        if (settled) return;
        settled = true;
        reject(new Error((label || "request") + " timed out"));
      }, ms);
      promise.then(function (v) {
        if (settled) return;
        settled = true; clearTimeout(t); resolve(v);
      }, function (e) {
        if (settled) return;
        settled = true; clearTimeout(t); reject(e);
      });
    });
  }
  function delay(ms) { return new Promise(function (res) { setTimeout(res, ms); }); }

  function postEndpoint(payload, ms) {
    return fetch(CFG.endpoint, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(payload), redirect: "follow" })
      .then(function (r) { return r.json(); })
      .then(function (j) { if (j && j.ok) return j; var err = new Error((j && j.error) || "server error"); err.fatal = !!(j && j.fatal); err.body = j; throw err; });
  }
  // Retry only after a response we can see. Do not retry a timed-out create: that would risk a second Drive/Sheet record.
  async function postEndpointRetry(payload, tries, ms, allowTimeoutRetry) {
    var last;
    for (var i = 0; i < tries; i++) {
      try { return await timeoutOf(postEndpoint(payload, ms), ms, payload.action || "endpoint"); }
      catch (e) {
        last = e;
        if (e && e.fatal) break;
        var timedOut = e && /timed out/.test(String(e.message || e));
        if (timedOut && !allowTimeoutRetry) break;
        if (i < tries - 1) await delay(800 * (i + 1));
      }
    }
    throw last;
  }

  function sbInsert(row) {
    var S = CFG.supabase;
    return fetch(S.url + "/functions/v1/intake-submit", { method: "POST", headers: { apikey: S.key, Authorization: "Bearer " + S.key, "Content-Type": "application/json" }, body: JSON.stringify(row) })
      .then(function (r) {
        if (r.status === 429) return { ok: false, fatal: true, error: "Please wait a bit and try again, or email hello@answerpinned.com." };
        // 409 duplicate_ref means this Client ID is already in intake_submissions.
        if (r.status === 409) return { ok: true, id: row.ref, duplicate: true };
        if (r.ok) return r.json().then(function (j) { return { ok: true, id: j && j.ref }; });
        return r.text().then(function (t) { return { ok: false, error: "save failed (" + r.status + ")", fatal: r.status >= 400 && r.status < 500, detail: t }; });
      });
  }
  function saveSupabase(id, rec, agreement, meta, rc) {
    return timeoutOf(sbInsert({
      ref: id, kind: "signup", plan: clip(rec.plan, 40), business_name: clip(rec.business_name, 160), contact_name: clip(rec.contact_name, 120),
      email: clip(rec.email, 254), phone: clip(rec.contact_phone, 40),
      payload: { record: rec, client_ts: meta.client_ts, fill_ms: meta.fill_ms, page: meta.page },
      agreement: agreement, renew_consent: rc || null, hp: meta.hp || null, user_agent: clip(meta.ua, 400)
    }).then(function (r) {
      if (r && r.ok) { r.id = r.id || id; return r; }
      var err = new Error((r && r.error) || "supabase error"); err.fatal = !!(r && r.fatal); throw err;
    }), SB_MS, "supabase");
  }

  function blobToB64(blob) {
    return new Promise(function (res, rej) {
      var fr = new FileReader();
      fr.onload = function () { res(String(fr.result).split(",")[1]); };
      fr.onerror = rej; fr.readAsDataURL(blob);
    });
  }
  function setProgress(p) { var bar = $("progress"); bar.hidden = false; bar.firstElementChild.style.width = Math.round(p * 100) + "%"; }
  function say(t, bad) { var m = $("form-msg"); m.textContent = t; m.style.color = bad ? "#c0392b" : ""; }

  function checkoutUrl(plan, email, ref) {
    if (!PAID_OPEN || !STRIPE[plan]) return location.origin + "/scan.html"; // never hand out a Stripe URL while paid plans are closed
    var q = new URLSearchParams(); q.set("prefilled_email", email); q.set("client_reference_id", ref);
    return STRIPE[plan].url + (STRIPE[plan].url.indexOf("?") < 0 ? "?" : "&") + q.toString();
  }
  function collect() {
    var v = function (n) { return form.elements[n].value.trim(); };
    var plan = selectedPlan();
    var record = {
      plan: plan, plan_name: plan === "website" ? WEBSITE.name : STRIPE[plan].name,
      contact_name: v("contact_name"), email: v("email"), contact_phone: v("contact_phone"),
      business_name: v("business_name"), category: v("category"), business_phone: v("business_phone"),
      website: v("website"),
      address: { street: v("street"), city: v("city"), state: v("state"), zip: v("zip"), hidden_from_customers: true },
      service_area_cities: cities.slice(), hours: readHours(), services: v("services"),
      logo_expected: logo ? 1 : 0, photos_expected: photos.length
    };
    if (plan === "website" && $("website_build")) record.website_build = $("website_build").value;
    if (plan === "bundle") record.website_build = "Starter one-page, included in the Starter Bundle ($499)";
    if (SCAN_REF) record.scan_ref = SCAN_REF;
    return record;
  }
  // Records the exact monthly-renewal consent the person ticked (only when the chosen plan renews). Sent to the Apps Script as renew_consent.
  // text_version names the wording, text_hash is the SHA-256 of the exact label shown next to the box at submit time.
  var RENEW_VERSION = "renew-2026-12-06";
  async function renewConsent(plan) {
    if (!SUBS[plan] || !renew || !renew.checked) return null;
    var text = $("renew-text").textContent, hash = "";
    try {
      var buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
      hash = Array.prototype.map.call(new Uint8Array(buf), function (b) { return ("0" + b.toString(16)).slice(-2); }).join("");
    } catch (x) { hash = ""; }
    return { consented: true, consented_at: new Date().toISOString(), plan: plan, text_version: RENEW_VERSION + "-" + plan, text_hash: hash, text_hash_alg: "sha256", text: text };
  }
  function acceptance() {
    return { accepted: true, version: VERSION, accepted_at: new Date().toISOString(), agreement_url: location.origin + "/agreement.html", text: AGREE_TEXT, page: location.href.split("?")[0] };
  }
  function newRef() { return "AP-" + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase(); }

  function escapeHtml(s) { return String(s).replace(/[<>&]/g, ""); }
  function emailFallbackHref(data, acc, ref) {
    var lines = ["AnswerPinned signup " + ref, "Plan: " + data.plan_name, "Name: " + data.contact_name, "Email: " + data.email, "Mobile: " + data.contact_phone,
      "Business: " + data.business_name, "Category: " + data.category, "Business phone: " + data.business_phone, "Website: " + (data.website || "(none)"),
      "Address (private, hidden from customers): " + [data.address.street, data.address.city, data.address.state, data.address.zip].join(", "),
      "Service area: " + data.service_area_cities.join(", "),
      "Hours: " + data.hours.map(function (h) { return h.day.slice(0, 3) + " " + (h.closed ? "closed" : h.open + "-" + h.close); }).join("; "),
      "Services: " + data.services.replace(/\n+/g, "; "),
      "Agreement " + acc.version + " accepted at " + acc.accepted_at + ": " + AGREE_TEXT,
      "", "(Please attach your logo and 10 to 20 real photos: exterior, interior, team, products, jobs.)"];
    if (data.plan === "website") lines.splice(2, 0, "Website option: " + (data.website_build || "(not chosen)"), "Pricing: confirmed on intake. No card payment on this form.");
    return "mailto:hello@answerpinned.com?subject=" + encodeURIComponent("AnswerPinned signup " + ref + " - " + data.business_name) + "&body=" + encodeURIComponent(lines.join("\n"));
  }
  function showEmailFallback(data, acc, ref) {
    var href = emailFallbackHref(data, acc, ref);
    if (data.plan === "website") {
      say("Request ready. We confirm the website price on intake before any deposit. This form does not take payment.");
      $("after").innerHTML = '<div class="notice">We couldn\'t save your details online just now. Please email your details and photos. We confirm the price before any deposit.</div>' +
        '<p><a class="btn solid" id="mail-btn" href="' + href.replace(/&/g, "&amp;") + '">Email this website request</a></p>';
    } else {
      say("Step 1: send the email below so we have your details. Step 2: continue to secure checkout.");
      $("after").innerHTML = '<div class="notice">We couldn\'t save your details online just now. Please send your details and photos by email, then pay.</div>' +
        '<p><a class="btn solid" id="mail-btn" href="' + href.replace(/&/g, "&amp;") + '">1. Open the email with my details</a></p>' +
        '<p><a class="btn line" id="pay-btn" href="' + checkoutUrl(data.plan, data.email, ref).replace(/&/g, "&amp;") + '" rel="noopener">2. Continue to secure checkout</a></p>';
    }
    window.location.href = href;
  }

  /* ---------- submit ---------- */
  var busy = false;
  form.addEventListener("submit", async function (e) {
    e.preventDefault();
    if (busy) return;
    if (!PAID_OPEN && selectedPlan() && selectedPlan() !== "website") { say("Paid plans open soon. Please start with the free audit at scan.html.", true); return; }
    if (!agree.checked) { say("Please tick the agreement box to continue.", true); return; }
    if (needsRenew() && !(renew && renew.checked)) { say("Please tick the monthly renewal box to continue.", true); return; }
    var bad = validate();
    if (bad) {
      say("Please finish the highlighted fields.", true);
      bad.scrollIntoView({ behavior: "smooth", block: "center" });
      if (bad.focus && bad.tagName) { try { bad.focus({ preventScroll: true }); } catch (x) {} }
      if (bad.reportValidity) bad.reportValidity();
      return;
    }
    if (form.elements.company_website.value) return; // honeypot
    var data = collect(), acc = acceptance(), rc = await renewConsent(data.plan);
    if (photos.length < 10 && !confirm("You've added " + photos.length + " photo" + (photos.length === 1 ? "" : "s") + ". We ask for 10 to 20 real photos so your profile looks great. Continue anyway? (You can email more later.)")) return;

    busy = true; submit.disabled = true; $("after").innerHTML = "";

    var endpointOn = hasEndpoint(), supabaseOn = hasSupabase();
    if (!endpointOn && !supabaseOn) {
      showEmailFallback(data, acc, newRef());
      busy = false; submit.disabled = false; return;
    }

    var meta = { client_ts: openedAt, fill_ms: Date.now() - openedAt, hp: form.elements.company_website.value, ua: navigator.userAgent, page: location.href.split("?")[0] };
    var asOk = false, sbOk = false, id = null, token = null, failed = [];

    try {
      say("Saving your details…"); setProgress(0.05);

      // Apps Script issues the Sheet Client ID. Reuse that as the Supabase ref and Stripe client_reference_id (no Code.gs change).
      if (endpointOn) {
        try {
          var created = await postEndpointRetry({ action: "create", ref: newRef(), record: data, agreement: acc, renew_consent: rc, client_ts: meta.client_ts, fill_ms: meta.fill_ms, hp: meta.hp, ua: meta.ua }, 1, AS_CREATE_MS, false);
          if (created && created.ok && created.id && created.id !== "AP-OK") {
            asOk = true; id = created.id; token = created.token || null;
          }
        } catch (err) { asOk = false; }
      }
      if (!id) id = newRef();

      var started = Date.now();
      var sbPromise = supabaseOn
        ? saveSupabase(id, data, acc, meta, rc).then(function (r) { sbOk = !!(r && r.ok); return r; }, function () { sbOk = false; return { ok: false }; })
        : Promise.resolve({ ok: false, skipped: true });

      if (asOk && token) {
        var queue = [];
        if (logo) queue.push({ cat: "logo", name: logo.name, blob: logo.blob });
        photos.forEach(function (p) { queue.push({ cat: p.cat, name: p.name, blob: p.blob }); });
        var pn = 0;
        for (var i = 0; i < queue.length; i++) {
          if (Date.now() - started > AFTER_CREATE_MS) {
            for (var j = i; j < queue.length; j++) failed.push(queue[j].name);
            break;
          }
          var it = queue[i];
          if (it.cat !== "logo") pn++;
          say("Uploading " + (it.cat === "logo" ? "your logo" : "photo " + pn + " of " + photos.length) + "…");
          try {
            var b64 = await blobToB64(it.blob);
            var remain = Math.max(4000, AFTER_CREATE_MS - (Date.now() - started));
            await postEndpointRetry({ action: "file", id: id, token: token, category: it.cat, filename: it.name.replace(/\.[^.]+$/, "") + "." + extFor(it.blob), mime: it.blob.type, data: b64 }, 2, Math.min(AS_FILE_MS, remain), true);
          } catch (err) { failed.push(it.name); }
          setProgress(0.15 + 0.7 * ((i + 1) / queue.length));
        }
        try {
          var remainF = Math.max(4000, AFTER_CREATE_MS - (Date.now() - started));
          await postEndpointRetry({ action: "finish", id: id, token: token, files_attempted: queue.length, files_failed: failed }, 1, Math.min(AS_FINISH_MS, remainF), false);
        } catch (x) {}
      }

      try { await timeoutOf(sbPromise, Math.max(2000, SB_MS - (Date.now() - started)), "supabase"); } catch (x) {}
      setProgress(1);

      if (!asOk && !sbOk) {
        showEmailFallback(data, acc, id);
        busy = false; submit.disabled = false; return;
      }

      var needEmailPhotos = (logo || photos.length) && (!endpointOn || !asOk || failed.length);
      if (needEmailPhotos) { try { sessionStorage.setItem("ap_photos_pending", "1"); } catch (x) {} }

      if (data.plan === "website") {
        say("Request saved (reference " + id + "). We confirm the website price on intake. There is no online payment for websites yet." + (needEmailPhotos ? " Please email your logo and photos to hello@answerpinned.com with your reference." : ""));
        $("after").innerHTML = '<div class="notice">Reference <strong>' + escapeHtml(id) + '</strong>. We will email you to confirm the price before any deposit.</div>';
        busy = false; gate(); return;
      }

      var go = checkoutUrl(data.plan, data.email, id);
      try { sessionStorage.setItem("ap_client_ref", id); } catch (x) {}
      if (failed.length) {
        say("Your details are saved (reference " + id + "), but " + failed.length + " file" + (failed.length === 1 ? "" : "s") + " didn't upload.", true);
        $("after").innerHTML = '<div class="notice">Please email these to <a href="mailto:hello@answerpinned.com?subject=' + encodeURIComponent("Photos for " + id) + '">hello@answerpinned.com</a> with reference <strong>' + escapeHtml(id) + '</strong>: ' + failed.map(function (n) { return escapeHtml(n); }).join(", ") + '.</div><p><a class="btn solid" href="' + go.replace(/&/g, "&amp;") + '">Continue to secure checkout</a></p>';
        busy = false; return;
      }
      if (needEmailPhotos) {
        var mail = "mailto:hello@answerpinned.com?subject=" + encodeURIComponent("Photos for " + id + " - " + data.business_name);
        say("Your details are saved (reference " + id + "). Please email your logo and photos, then continue to checkout.");
        $("after").innerHTML = '<p><a class="btn line" href="' + mail.replace(/&/g, "&amp;") + '">1. Email my photos (reference ' + escapeHtml(id) + ')</a></p><p><a class="btn solid" href="' + go.replace(/&/g, "&amp;") + '">2. Continue to secure checkout</a></p>';
        busy = false; return;
      }
      say("All saved. Taking you to secure checkout…");
      window.location.href = go;
    } catch (err) {
      if (asOk || sbOk) {
        say("Your details are saved (reference " + id + "), but something went wrong at the last step. You can continue to checkout, or email hello@answerpinned.com.", true);
        if (data.plan !== "website" && id) {
          $("after").innerHTML = '<p><a class="btn solid" href="' + checkoutUrl(data.plan, data.email, id).replace(/&/g, "&amp;") + '">Continue to secure checkout</a></p>';
        }
        busy = false; gate();
        return;
      }
      showEmailFallback(data, acc, id || newRef());
      busy = false; submit.disabled = false;
    }
  });
})();
