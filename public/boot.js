// The boot bar (before the game's scripts arrive): the game sets where it has got to (window.__bootProgress),
// and the bar eases there, creeping on a little inside each stage so it never looks stuck.
(function () {
  var shown = 0, target = 0.04, done = false;
  var root = document.getElementById('boot');
  var fill = root.querySelector('.boot-bar i'), pct = root.querySelector('.boot-pct'), bar = root.querySelector('.boot-load'), sub = root.querySelector('.boot-sub');
  window.__bootProgress = function (k, label) {
    target = Math.max(target, Math.min(1, k));
    if (label) sub.textContent = label;
    if (k >= 1) done = true;
  };
  function frame() {
    if (!root.isConnected) return;
    // Toward the stage just reached; within a stage, a slow creep that stops short of the next one.
    var goal = done ? 1 : Math.min(target + 0.06, 0.97);
    shown += (goal - shown) * (done ? 0.3 : shown < target ? 0.12 : 0.012);
    if (done && goal - shown < 0.004) shown = 1;
    var n = Math.round(shown * 100);
    fill.style.width = n + '%';
    pct.textContent = n + '%';
    bar.setAttribute('aria-valuenow', String(n));
    if (n >= 100) window.__bootFull = true;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
