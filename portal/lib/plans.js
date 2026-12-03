// Published offer copy for the portal tier picker.
// Alternate discount prices are not offered here.

export const ASSISTANT_MONTHLY_LIMIT = 40;

export const PLANS = {
  audit: {
    id: "audit",
    name: "Free audit",
    priceLabel: "$0",
    cadence: "",
    mode: "none",
    blurb: "We look at how you show up on Google and send a plain-English report. No payment.",
    points: [
      "An audit stored on your account",
      "What is wrong, worst problems first",
      "No payment and no subscription",
    ],
    note: "",
  },
  fix: {
    id: "fix",
    name: "Google identity fix",
    priceLabel: "$260",
    cadence: "one time",
    mode: "payment",
    blurb: "We correct the facts the audit finds. One payment. Nothing recurring.",
    points: [
      "Google Business Profile: name, phone, address, hours, and categories",
      "The same name, phone, and address matched on the major sites Google checks",
      "Work started within 48 hours of payment",
      "Before-and-after screenshots and a list of what changed",
    ],
    note: "Google sometimes takes longer than 48 hours to review edits. We tell you when that happens.",
  },
  keep: {
    id: "keep",
    name: "Keep Pinned",
    priceLabel: "$99",
    cadence: "/month",
    mode: "subscription",
    blurb: "For 1 location. We keep the facts current after the fix.",
    points: [
      "Daily profile and listing checks, with fixes within 2 business days",
      "Reply drafts for every new review within 1 business day",
      "2 Google posts a month",
      "AI-answer checks twice a month",
      "A monthly watch of the top 5 competitors",
      "A weekly update and a monthly report",
    ],
    note: "Month to month. Cancel anytime by emailing hello@answerpinned.com. The $260 fix is separate.",
  },
  plus: {
    id: "plus",
    name: "Keep Pinned Plus",
    priceLabel: "$249",
    cadence: "/month",
    mode: "subscription",
    blurb: "Recommended for businesses with 2 or more locations, or 10 or more employees. Covers up to 9 locations.",
    points: [
      "Up to 9 locations, instead of the 1 location on Keep Pinned. 10 or more locations get a written quote.",
      "Same-business-day listing fixes and alerts, instead of within 2 business days",
      "4 Google posts a month per location, plus a photo plan from your real work, instead of 2 posts a month",
      "Weekly AI-answer checks, instead of twice a month",
      "Weekly watch of the top 5 competitors per location, instead of monthly",
      "Reply drafts within 1 business day, plus a written plan for difficult reviews",
      "A quarterly strategy call",
    ],
    note: "This is what $249/month adds beyond Keep Pinned ($99/month). The $260 Google identity fix is a separate one-time payment and is not included. A person reviews changes before they go live. No contract. Cancel anytime by emailing hello@answerpinned.com.",
  },
};

export const PLAN_ORDER = ["audit", "fix", "keep", "plus"];

const STATUS_LABELS = {
  active: "Active",
  pending: "Pending",
  past_due: "Payment failed",
  inactive: "Inactive",
  canceled: "Canceled",
};

export function planStatusLabel(status) {
  return STATUS_LABELS[status] || "Pending";
}

export function auditStatusLabel(status) {
  if (status === "in_progress") return "In progress";
  if (status === "complete") return "Complete";
  return "Pending";
}

const RANK = { plus: 4, keep: 3, fix: 2, audit: 1 };

export function primaryPlan(plans) {
  const usable = (plans || []).filter((plan) =>
    plan && (plan.status === "active" || plan.status === "past_due" || plan.status === "pending")
  );
  usable.sort((a, b) => (RANK[b.tier] || 0) - (RANK[a.tier] || 0));
  return usable[0] || null;
}
