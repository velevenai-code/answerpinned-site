// Signup intake. Paid plans redirect to the existing Stripe Payment Links.
// Website builds stay on this page and open an email. Nothing is stored in the browser.
document.addEventListener("DOMContentLoaded", function () {
  var cfg = window.AP_INTAKE;
  if (!cfg) return;
  var params = new URLSearchParams(window.location.search);
  var form = document.getElementById("signup-form");
  var planSelect = document.getElementById("plan");
  var buildWrap = document.getElementById("build-wrap");
  var buildSelect = document.getElementById("build");
  var summary = document.getElementById("plan-summary");
  var submit = document.getElementById("signup-submit");
  var msg = document.getElementById("form-msg");
  var agree = document.getElementById("agree");

  cfg.order.forEach(function (id) {
    var plan = cfg.plans[id];
    var option = document.createElement("option");
    option.value = id;
    option.textContent = plan.name + " · " + plan.price;
    planSelect.appendChild(option);
  });

  var asked = params.get("plan");
  if (cfg.plans[asked]) planSelect.value = asked;
  var build = params.get("build");
  if (build && Array.prototype.some.call(buildSelect.options, function (option) { return option.value === build; })) {
    buildSelect.value = build;
  }

  function priceHtml(price) {
    return price
      .replace("/month", "<small>/month</small>")
      .replace(" one time", "<small> one time</small>");
  }

  function paint() {
    var plan = cfg.plans[planSelect.value];
    var website = !!(plan && plan.id === "website");
    buildWrap.hidden = !website;
    buildSelect.disabled = !website;
    buildSelect.required = website;
    summary.replaceChildren();
    if (!plan) {
      summary.appendChild(Object.assign(document.createElement("p"), { textContent: "Choose a plan to see what happens next." }));
      submit.textContent = "Continue";
      return;
    }
    var step = document.createElement("div");
    step.className = "step";
    step.textContent = website ? "REQUEST · PRICE CONFIRMED ON INTAKE" : "AGREEMENT, THEN STRIPE";
    var title = document.createElement("h3");
    title.textContent = plan.name;
    var price = document.createElement("div");
    price.className = "price";
    price.innerHTML = priceHtml(plan.price);
    var detail = document.createElement("p");
    detail.textContent = plan.detail;
    summary.append(step, title, price, detail);
    submit.textContent = website ? "Request a build" : "Continue to secure payment";
  }

  planSelect.addEventListener("change", paint);
  paint();

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    msg.replaceChildren();
    msg.style.color = "";
    if (form.querySelector("[name=_gotcha]").value) return;
    if (!agree.checked) {
      msg.style.color = "#b02a2a";
      msg.textContent = "Check the agreement box before continuing. The service agreement is required.";
      agree.focus();
      return;
    }
    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }
    var plan = cfg.plans[planSelect.value];
    if (!plan) return;
    var email = form.email.value.trim();

    if (plan.mode === "intake" || !plan.stripe) {
      var lines = [];
      new FormData(form).forEach(function (value, key) {
        if (key !== "_gotcha" && value) lines.push(key + ": " + value);
      });
      lines.push("pricing: confirmed on intake");
      lines.push("payment: none on this form");
      var href = "mailto:hello@answerpinned.com?subject=" + encodeURIComponent("Website build request") + "&body=" + encodeURIComponent(lines.join("\n"));
      msg.style.color = "#0a6f65";
      msg.append(
        document.createTextNode("Request ready. We confirm the website price on intake before any deposit. This form does not take payment. "),
        Object.assign(document.createElement("a"), { href: href, textContent: "Email this request" }),
        document.createTextNode(" if your mail app did not open.")
      );
      window.location.href = href;
      return;
    }

    var reference = cfg.referenceId(plan.id);
    var url = cfg.checkoutUrl(plan.id, email, reference);
    var expected = plan.stripe;
    if (!url || url.indexOf(expected) !== 0) {
      msg.style.color = "#b02a2a";
      msg.textContent = "The payment link did not match. Email hello@answerpinned.com and we will send it.";
      return;
    }
    window.location.assign(url);
  });
});
