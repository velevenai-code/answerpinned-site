// Static prototype. State lives in memory for this page view only.
// No network calls, no localStorage, no tokens, no passwords kept.
(function () {
  var steps = ["account", "plan", "google", "app"];
  var state = { name: "", email: "", business: "", plan: "", google: false };

  var plans = {
    audit: { name: "Free audit", price: "$0", blurb: "A written look at the public facts. No payment." },
    fix: { name: "Google identity fix", price: "$260 one time", blurb: "One-time correction of the facts the audit finds. Not included in the monthly plans." },
    shop: { name: "Keep Pinned", price: "$99/month", blurb: "One location, 2 posts a month, fixes within 2 business days, weekly update and a monthly report." },
    growing: { name: "Keep Pinned Plus", price: "$249/month", blurb: "Bigger businesses: up to 9 profiles, more posts and photo updates, priority turnaround, plus the monthly report." }
  };

  var accountForm = document.getElementById("account-form");
  var planGrid = document.getElementById("plan-grid");
  var planNext = document.getElementById("plan-next");
  var googleButton = document.getElementById("google-button");
  var googleResult = document.getElementById("google-result");
  var thread = document.getElementById("thread");
  var chatForm = document.getElementById("chat-form");
  var chatInput = document.getElementById("chat-input");

  function show(step) {
    steps.forEach(function (name) {
      document.getElementById("step-" + name).hidden = name !== step;
      document.getElementById("crumb-" + name).classList.toggle("on", name === step);
    });
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function badge() {
    return el("div", "badge", "Pending approval");
  }

  function previewTable(title, rows) {
    var box = el("div", "preview");
    box.appendChild(el("header", null, title));
    rows.forEach(function (row) {
      var line = el("div", "rowline");
      var value = el("span");
      value.appendChild(document.createTextNode(row[1]));
      if (row[2]) value.appendChild(el("span", "was", row[2]));
      line.append(el("span", null, row[0]), value);
      box.appendChild(line);
    });
    return box;
  }

  function addUser(text) {
    thread.appendChild(el("div", "bubble user", text));
  }

  function addBot(text, extra) {
    var bubble = el("div", "bubble bot");
    bubble.appendChild(el("p", null, text));
    if (extra) bubble.appendChild(extra);
    bubble.appendChild(badge());
    bubble.appendChild(el("p", "note", "Nothing is sent to Google. When this is live, the change stays pending until you approve the preview."));
    thread.appendChild(bubble);
    bubble.scrollIntoView({ block: "nearest" });
  }

  function listingPreview() {
    return previewTable("Listing preview · " + (state.business || "Your business"), [
      ["Phone", "(555) 010-0142", "(555) 010-0199"],
      ["Services", "Add water heater installation", ""]
    ]);
  }

  function hoursPreview() {
    return previewTable("Hours preview", [
      ["Mon–Fri", "7:00 a.m.–6:00 p.m.", "8:00 a.m.–5:00 p.m."],
      ["Saturday", "8:00 a.m.–12:00 p.m.", "Closed"]
    ]);
  }

  function salePreview() {
    var box = el("div", "preview");
    box.appendChild(el("header", null, "Google post preview"));
    box.appendChild(el("div", "copy", "Spring AC tune-up · $89"));
    box.appendChild(el("div", "copy", "Book a tune-up this month. We check the filter, coils, and thermostat. Call " + (state.business || "the shop") + "."));
    return box;
  }

  function respond(text) {
    var q = text.toLowerCase();
    if (/hour|open|close|saturday|sunday/.test(q)) {
      addBot("Here is the hours change I would submit. It is pending your approval.", hoursPreview());
      return;
    }
    if (/sale|offer|special|discount|post/.test(q)) {
      addBot("Here is the sale post I would publish. It is pending your approval.", salePreview());
      return;
    }
    if (/listing|phone|address|categor|service|info|update/.test(q)) {
      addBot("Here is the listing update I would make. It is pending your approval.", listingPreview());
      return;
    }
    var bubble = el("div", "bubble bot");
    bubble.appendChild(el("p", null, "I can preview a listing update, an hours change, or a sale post. Ask for one of those. This prototype does not change a live profile."));
    thread.appendChild(bubble);
  }

  accountForm.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!accountForm.checkValidity()) {
      accountForm.reportValidity();
      return;
    }
    state.name = accountForm.elements.namedItem("name").value.trim();
    state.email = accountForm.elements.namedItem("email").value.trim();
    state.business = accountForm.elements.namedItem("business").value.trim();
    accountForm.elements.namedItem("password").value = "";
    show("plan");
  });

  Object.keys(plans).forEach(function (id) {
    var plan = plans[id];
    var button = el("button", "choice");
    button.type = "button";
    button.append(el("span", null, plan.price), el("strong", null, plan.name), el("p", null, plan.blurb));
    button.addEventListener("click", function () {
      state.plan = id;
      planGrid.querySelectorAll(".choice").forEach(function (node) { node.classList.remove("on"); });
      button.classList.add("on");
      planNext.disabled = false;
    });
    planGrid.appendChild(button);
  });

  planNext.addEventListener("click", function () {
    if (!state.plan) return;
    show("google");
  });
  document.getElementById("plan-back").addEventListener("click", function () { show("account"); });

  googleButton.addEventListener("click", function () {
    state.google = true;
    googleResult.replaceChildren();
    googleResult.append(
      el("p", null, "Sample connection only."),
      el("p", null, (state.business || "Your business") + " · one sample location"),
      el("p", "note", "This did not contact Google. The live button will use Google's official sign-in and the Business Profile API.")
    );
    document.getElementById("google-continue").hidden = false;
  });

  document.getElementById("google-continue").addEventListener("click", function () {
    document.getElementById("who-name").textContent = state.name || "Sample owner";
    document.getElementById("who-business").textContent = state.business || "Sample business";
    document.getElementById("who-plan").textContent = plans[state.plan].name + " · " + plans[state.plan].price;
    document.getElementById("who-google").textContent = state.google ? "Sample profile linked. Not a real Google account." : "Not connected";
    thread.replaceChildren();
    var hello = el("div", "bubble bot");
    hello.appendChild(el("p", null, "Ask me to update listing info, change the hours, or post a sale. I will show a preview and mark it pending approval."));
    thread.appendChild(hello);
    show("app");
  });

  document.querySelectorAll("[data-ask]").forEach(function (button) {
    button.addEventListener("click", function () {
      var text = button.getAttribute("data-ask");
      addUser(text);
      respond(text);
    });
  });

  chatForm.addEventListener("submit", function (event) {
    event.preventDefault();
    var text = chatInput.value.trim();
    if (!text) return;
    chatInput.value = "";
    addUser(text);
    respond(text);
  });

  document.getElementById("restart").addEventListener("click", function () {
    state.plan = "";
    state.google = false;
    accountForm.reset();
    planNext.disabled = true;
    googleResult.replaceChildren();
    document.getElementById("google-continue").hidden = true;
    show("account");
  });

  show("account");
})();
