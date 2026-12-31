// Hide the wordmark and project rail before first paint. The homepage stays
// visible when this script never runs, and a timeout restores it if app.js fails.
(function () {
  var root = document.documentElement;
  var reduce = false;
  try {
    reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (e) {}
  if (reduce) return;

  // performance.now() is milliseconds since navigation start. The fade is
  // scheduled from that clock, so module load, shader compile, fonts, and
  // window.load cannot push the homepage later.
  var REVEAL_AT = 300;
  var SETTLE_AT = 800;
  var synced = false;

  root.classList.add('boot');

  function applyDelay() {
    // A negative delay catches the CSS animation up to navigation time when
    // the reveal class or the first paint lands after 300ms.
    root.style.setProperty('--ui-reveal-delay', (REVEAL_AT - performance.now()) + 'ms');
  }

  function reveal() {
    if (root.classList.contains('ui-on')) return;
    applyDelay();
    root.classList.add('ui-on');
    try { performance.mark('nanobot-ui-reveal'); } catch (e) {}
  }

  function settle() {
    if (!root.classList.contains('ui-on')) reveal();
    root.classList.add('ui-settled');
  }

  function syncToPaint() {
    if (synced || !root.classList.contains('ui-on') || root.classList.contains('ui-settled')) return;
    synced = true;
    applyDelay();
  }

  function tick() {
    if (performance.now() >= REVEAL_AT) reveal();
    if (root.classList.contains('ui-on')) {
      syncToPaint();
      return;
    }
    if (performance.now() < SETTLE_AT) requestAnimationFrame(tick);
  }

  applyDelay();
  setTimeout(reveal, Math.max(0, REVEAL_AT - performance.now()));
  setTimeout(settle, Math.max(0, SETTLE_AT - performance.now()));
  setTimeout(reveal, 3000);
  requestAnimationFrame(tick);
})();
