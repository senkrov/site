// Hide the wordmark and project rail before first paint. The homepage stays
// visible when this script never runs, and a timeout restores it if app.js fails.
(function () {
  var root = document.documentElement;
  var reduce = false;
  try {
    reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (e) {}
  if (!reduce) root.classList.add('boot');
  setTimeout(function () {
    root.classList.add('ui-on');
  }, 20000);
})();
