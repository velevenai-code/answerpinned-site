// ROSCA gate: the subscription pay link stays disabled until the renewal-terms box is ticked.
document.querySelectorAll("a[data-gate]").forEach(function (a) {
  var box = document.getElementById(a.dataset.gate);
  function sync() { var on = box.checked; a.setAttribute("aria-disabled", on ? "false" : "true"); a.classList.toggle("is-off", !on); }
  box.addEventListener("change", sync); sync();
  a.addEventListener("click", function (e) { if (!box.checked) { e.preventDefault(); box.focus(); } });
});
