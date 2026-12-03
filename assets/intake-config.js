// Plan catalog for signup.html. Stripe Payment Link URLs are the live checkout links.
// Do not replace them. Website builds have no Stripe product and must not be sent to Stripe.
(function (root) {
  var PLANS = {
    fix: {
      id: "fix",
      name: "Google identity fix",
      price: "$260 one time",
      detail: "We correct the name, phone, address, hours, and categories the audit finds, and match them where Google checks. One payment. Nothing recurring. No ranking guarantee.",
      stripe: "https://buy.stripe.com/fZu8wR0us42HctC7mNfMA00",
      mode: "payment"
    },
    shop: {
      id: "shop",
      name: "Keep Pinned",
      price: "$99/month",
      detail: "One location. Daily checks, reply drafts, 2 Google posts a month, and a weekly update plus a monthly report. The $260 fix is separate.",
      stripe: "https://buy.stripe.com/fZu9AV2CAeHl8dm8qRfMA01",
      mode: "subscription"
    },
    growing: {
      id: "growing",
      name: "Keep Pinned Plus",
      price: "$249/month",
      detail: "For bigger businesses: up to 9 profiles, more posts and photo updates, and priority turnaround. The monthly report is included. The $260 fix is separate.",
      stripe: "https://buy.stripe.com/9B65kF0usar51OY5eFfMA02",
      mode: "subscription"
    },
    website: {
      id: "website",
      name: "Website build",
      price: "Confirmed on intake",
      detail: "Starter is quoted at $850. Standard is quoted at $1,650. Site Care is $29/month. We confirm the price on intake before any deposit. This form does not open a card checkout.",
      stripe: null,
      mode: "intake"
    }
  };

  function checkoutUrl(planId, email, reference) {
    var plan = PLANS[planId];
    if (!plan || !plan.stripe) return null;
    var url = new URL(plan.stripe);
    url.searchParams.set("prefilled_email", email);
    url.searchParams.set("client_reference_id", reference);
    return url.toString();
  }

  function referenceId(planId) {
    var alphabet = "abcdefghijklmnopqrstuvwxyz0123456789";
    var chunk = "";
    for (var i = 0; i < 8; i++) chunk += alphabet.charAt(Math.floor(Math.random() * alphabet.length));
    return ("ap-" + planId + "-" + Date.now().toString(36) + "-" + chunk).slice(0, 200);
  }

  root.AP_INTAKE = {
    plans: PLANS,
    order: ["fix", "shop", "growing", "website"],
    checkoutUrl: checkoutUrl,
    referenceId: referenceId
  };
})(typeof window !== "undefined" ? window : globalThis);
