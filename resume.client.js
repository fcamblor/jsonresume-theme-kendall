(function () {
  var details = Array.prototype.slice.call(document.querySelectorAll('details.more'));
  var toggle = document.querySelector('[data-toggle-all]');

  function syncToggle() {
    if (!toggle) return;
    var allOpen = details.length > 0 && details.every(function (d) { return d.open; });
    toggle.setAttribute('aria-pressed', allOpen ? 'true' : 'false');
  }

  if (toggle) {
    toggle.addEventListener('click', function () {
      var open = toggle.getAttribute('aria-pressed') !== 'true';
      details.forEach(function (d) { d.open = open; });
      syncToggle();
    });
  }
  details.forEach(function (d) { d.addEventListener('toggle', syncToggle); });

  // Opening an entry from the timeline or a cross link reveals its details.
  function revealTarget() {
    var id = decodeURIComponent(location.hash.slice(1));
    var el = id && document.getElementById(id);
    if (!el) return;
    var more = el.querySelector('details.more');
    if (more) more.open = true;
  }
  window.addEventListener('hashchange', revealTarget);
  revealTarget();

  // Browser print: expand everything, then restore the reader's state.
  var before = null;
  window.addEventListener('beforeprint', function () {
    before = details.map(function (d) { return d.open; });
    details.forEach(function (d) { d.open = true; });
  });
  window.addEventListener('afterprint', function () {
    if (!before) return;
    details.forEach(function (d, i) { d.open = before[i]; });
    before = null;
    syncToggle();
  });

  // Highlight the section being read in the rail.
  var links = Array.prototype.slice.call(document.querySelectorAll('.toc a[href^="#"]'));
  var sections = links.map(function (a) { return document.querySelector(a.getAttribute('href')); }).filter(Boolean);
  if ('IntersectionObserver' in window && sections.length) {
    var visible = {};
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { visible[e.target.id] = e.isIntersecting; });
      var current = sections.filter(function (s) { return visible[s.id]; })[0];
      if (!current) return;
      links.forEach(function (a) {
        a.classList.toggle('is-active', a.getAttribute('href') === '#' + current.id);
      });
    }, { rootMargin: '-15% 0px -70% 0px' });
    sections.forEach(function (s) { io.observe(s); });
  }
})();
