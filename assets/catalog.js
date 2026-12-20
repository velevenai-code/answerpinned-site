// catalog.html: category filters with a live row counter. Rows expand natively via <details>.
(function () {
  var btns = [].slice.call(document.querySelectorAll(".fbtn"));
  var rows = [].slice.call(document.querySelectorAll(".xr"));
  var count = document.getElementById("row-count");
  if (!btns.length || !rows.length) return;
  var names = { all: "", google: "Google Fixes", web: "Websites", bundles: "Bundles & Care" };
  function apply(f, push) {
    var shown = 0;
    rows.forEach(function (r) {
      var on = f === "all" || r.dataset.cat === f;
      r.hidden = !on;
      if (!on && r.open) r.open = false;
      if (on) shown++;
    });
    btns.forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.filter === f)); });
    if (count) count.textContent = f === "all" ? "Showing " + shown + " of " + rows.length + " services" : "Showing " + shown + " of " + rows.length + " services · " + names[f];
    if (push && history.replaceState) history.replaceState(null, "", f === "all" ? location.pathname : location.pathname + "?show=" + f);
  }
  btns.forEach(function (b) { b.addEventListener("click", function () { apply(b.dataset.filter, true); }); });
  var q = (new URLSearchParams(location.search).get("show") || "").toLowerCase();
  apply(names.hasOwnProperty(q) ? q : "all", false);
})();
// Order buttons inside a row must not toggle the row open/closed.
document.querySelectorAll(".row-cta").forEach(function (a) {
  a.addEventListener("click", function (e) { e.stopPropagation(); });
  a.addEventListener("keydown", function (e) { if (e.key === " " || e.key === "Enter") e.stopPropagation(); });
});
