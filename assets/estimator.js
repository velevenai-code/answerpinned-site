// AnswerPinned (a Veleven Tech company) Visibility Check & Lead Estimator. Runs entirely in the browser.
// ASSUMPTIONS: per-issue "possible extra leads" percentages are AnswerPinned planning assumptions, NOT measured results.
// Kept deliberately small, and capped at 10% (conservative) / 20% (likely) of the owner's current monthly leads.
const ISSUES = {
  findable: {lo:3, hi:6, title:"Customers are having trouble finding you",
    cause:"When customers say they couldn't find you, or reached an old number, it usually means your name, phone or address is different across Google, Yelp, directories and your website.",
    fix:"Make your name, address and phone match everywhere, and correct or remove old listings.",
    src:"Insites' Sept 2026 Local AEO Benchmark of 8,347 audited local businesses found 95.6% had their name, website or phone wrong in at least one AI assistant's answer."},
  oldinfo: {lo:1, hi:2, title:"Old details may still be out there",
    cause:"After a move, a new number or a new name, old details often linger on directories, and AI tools can repeat them.",
    fix:"Track down the old address, phone and name across major directories and update them.", src:""},
  ai: {lo:2, hi:4, title:"AI assistants may not be naming you",
    cause:"When someone asks Google's AI or ChatGPT for your service nearby, it usually names only a few businesses. If your details are unclear or inconsistent, it picks someone else.",
    fix:"Give AI tools clear, consistent facts: service pages, structured data, matching listings, real reviews. Then check the answers regularly.",
    src:"BrightLocal (Sept 2026) found AI answers name 2–4 local businesses on average, and Insites' Oct 2026 Local AEO Benchmark found Google AI Overviews recommended a local business in only 11.5% of customer recommendation questions, though it recognized businesses by name 95.3% of the time."},
  gbp: {lo:3, hi:6, title:"Your Google Business Profile needs some love",
    cause:"Your Google profile is a main source for Google Maps and Google's AI answers. Old hours, missing services or no photos make you look closed or unclear.",
    fix:"Claim it if needed, then update hours, services, service area, photos and phone.", src:""},
  reviews: {lo:2, hi:4, title:"Not many recent reviews",
    cause:"Reviews are among the strongest signals tied to being recommended.",
    fix:"A simple, honest routine: ask every happy customer for a review (never fake or paid reviews).",
    src:"In 10,000 US local businesses, businesses surfaced by both ChatGPT and Perplexity averaged 133 Google reviews vs. about 11 for those surfaced by neither (Insites AI Visibility Report, 2026). That's a correlation, not a guarantee."},
  site: {lo:2, hi:4, title:"Your website doesn't spell out what you do and where",
    cause:"AI tools and search look for a clear page per service and the areas you serve. One page, or no site, gives them little to go on.",
    fix:"Add short pages for each main service and area, with FAQs and structured data.", src:""}
};
const CAP_LO = 10, CAP_HI = 20;
// Plans (owner self-selects; we never ask about revenue). Audit is free and the fix is $260 for everyone;
// monthly upkeep is $99 for one location, $249 (Keep Pinned Plus) for bigger businesses.
// 10+ locations get a custom quote. The form's team sizes are 1–5, 6–15, 16–50, and 51+.
const TIERS = {
  small:  {name:"Keep Pinned", mon:"Keep Pinned", audit:"Free", fix:"$260 one-time", mo:"$99", hfix:"$65", hmo:"$25"},
  bigger: {name:"Keep Pinned Plus", mon:"Keep Pinned Plus", audit:"Free", fix:"$260 one-time", mo:"$249", hfix:"$65", hmo:"$75"}
};
function suggestTier(loc, staff){
  if (["2-3","4-9","10+"].includes(loc) || staff === "16-50" || staff === "51+") return "bigger";
  return "small";
}
const $ = s => document.querySelector(s);
const money = n => "$" + Math.round(n).toLocaleString("en-US");
const range = (a,b,f=x=>x) => (f(a)===f(b)) ? f(a) : f(a) + "–" + f(b);

function compute(e){
  e && e.preventDefault();
  const f = new FormData($("#est-quiz")), v = k => f.get(k), found = [];
  if (v("trouble") !== "no") found.push("findable");
  if (v("changed") === "yes") found.push("oldinfo");
  if (v("ai") !== "yes") found.push("ai");
  if (v("gbp") !== "yes") found.push("gbp");
  if (v("reviews") !== "lots") found.push("reviews");
  if (v("site") !== "full") found.push("site");
  const leads = Math.max(0, +v("leads") || 0), close = Math.min(100, Math.max(0, +v("close") || 0)) / 100, job = Math.max(0, +v("job") || 0);
  let lo = Math.min(found.reduce((s,k)=>s+ISSUES[k].lo,0), CAP_LO), hi = Math.min(found.reduce((s,k)=>s+ISSUES[k].hi,0), CAP_HI);
  if (v("source") === "referral") { lo /= 2; hi /= 2; }   // little depends on search/AI, so halve
  const xl=[leads*lo/100, leads*hi/100], xc=[xl[0]*close, xl[1]*close], xr=[xc[0]*job, xc[1]*job];

  $("#est-results").hidden = false;
  const slow = v("slower");
  $("#slow-note").textContent = (slow === "much" || slow === "bit")
    ? "You said calls or bookings are slower than last year. That has many possible causes (season, prices, the economy), but if customers can't find you, or AI tools name a competitor instead, it's one of the easiest to fix."
    : "Good news: calls are holding steady. Fixing these now helps protect that.";
  $("#issues").innerHTML = found.length ? found.map((k,i)=>{const x=ISSUES[k]; return `<div class="card issue"><div class="step">ISSUE ${i+1}</div><h3>${x.title}</h3><p><strong>Likely cause:</strong> ${x.cause}</p><p><strong>The fix:</strong> ${x.fix}</p>${x.src?`<p class="note">${x.src}</p>`:""}</div>`}).join("")
    : `<div class="card"><h3>From your answers, no major gaps.</h3><p>A free scan can still double-check what AI tools actually say about you.</p></div>`;
  $("#n-issues").textContent = found.length;
  const tk = suggestTier(v("locations"), v("staff")), t = TIERS[tk];
  const locTxt = {"1":"1 location","2-3":"2–3 locations","4-9":"4–9 locations","10+":"10+ locations"}[v("locations")] || "your locations";
  $("#t-name").textContent = t.name + " plan";
  $("#t-why").textContent = `Based on ${locTxt} and a team of ${(v("staff") || "a few").replace("-", "–")} people. ` + (tk === "small" ? "Most single-location businesses fit Keep Pinned at $99/month: one profile, 2 posts a month, and a weekly update plus a monthly report." : "Keep Pinned Plus is $249/month for bigger businesses: multi-location shops, larger teams, or more services and categories. Beyond the $99 plan it covers up to 9 profiles, more posts and photo updates, and priority turnaround. Both plans include a monthly report. The $260 fix is separate. We don't guarantee rankings.") + (v("locations") === "10+" ? " With 10 or more locations, we'll send you a custom quote in writing first." : "");
  $("#t-audit").textContent = t.audit; $("#t-fix").textContent = t.fix; $("#t-mo").textContent = t.mo; $("#t-mon-name").textContent = t.mon;
  $("#h-fix").textContent = t.hfix; $("#h-reg").textContent = t.fix.split(" ")[0]; $("#h-mo").textContent = t.hmo;
  $("#f-fix").textContent = t.fix.split(" ")[0];
  const hard = v("struggling");
  $("#hardship-box").hidden = !(hard === "yes" || hard === "tough");
  $("#fresh-box").hidden = !$("#hardship-box").hidden || !(found.length >= 4 || v("ai") === "no");
  $("#r-leads").textContent = range(xl[0], xl[1], x=>x.toFixed(1));
  $("#r-clients").textContent = range(xc[0], xc[1], x=>x.toFixed(1));
  $("#r-rev").textContent = range(xr[0], xr[1], money);
  $("#r-pct").textContent = `+${lo.toFixed(1)}% to +${hi.toFixed(1)}%`;
  $("#r-inputs").textContent = `your ${leads} leads/month × ${(close*100).toFixed(0)}% win rate × ${money(job)} average job`;
  const hb = document.querySelector("#est-form input[name=hardship_request]"); if (hb) hb.checked = !$("#hardship-box").hidden;
  $("#ans-summary").value = JSON.stringify({answers:Object.fromEntries(f), issues:found, suggested_tier:tk, extra_leads:xl.map(x=>+x.toFixed(1)), extra_revenue:xr.map(Math.round)});
  $("#est-results").scrollIntoView({behavior:"smooth"});
}
document.addEventListener("DOMContentLoaded", () => { const q = $("#est-quiz"); if (q) q.addEventListener("submit", compute); });
