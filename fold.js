/* "Show 6 more": folds the end of a long list behind one button (Experience, Work). Loaded without defer at the foot
   of the list, so it runs before first paint and nothing below moves. Everything stays in the HTML, and in print, so
   the CV sync can keep rewriting the lists. The look is .expander in shared.css.
   siteFold(items, keep, { className, label }) returns the button, or nothing when there is too little to fold. */
(function () {
  'use strict';
  var n = 0;
  window.siteFold = function (items, keep, opt) {
    if (items.length <= keep + 1) return null;   /* never fold a single item: the button would take its place */
    var rest = [].slice.call(items, keep);
    var b = document.createElement('button');
    b.type = 'button'; b.className = opt.className;
    b.setAttribute('aria-expanded', 'false');
    b.setAttribute('aria-controls', rest.map(function (el) {
      el.classList.add('is-trimmed');
      return el.id || (el.id = 'fold-' + (++n));
    }).join(' '));
    b.textContent = opt.label(rest.length, false);
    b.addEventListener('click', function () {
      var open = b.getAttribute('aria-expanded') !== 'true', was = b.getBoundingClientRect().top;
      rest.forEach(function (el) { el.classList.toggle('is-trimmed', !open); });
      b.setAttribute('aria-expanded', String(open));
      b.textContent = opt.label(rest.length, open);
      /* closing takes a long list away above the button: keep the button where it was tapped, not a role further on */
      if (!open) window.scrollBy({ top: b.getBoundingClientRect().top - was, behavior: 'instant' });
    });
    return b;
  };
  /* The usual case: a bullet list, with the button straight after it */
  window.siteFoldList = function (list, keep) {
    var b = window.siteFold(list.children, keep, {
      className: 'expander fold-btn',
      label: function (k, open) { return open ? 'Show fewer' : 'Show ' + k + ' more'; }
    });
    if (b) list.parentNode.insertBefore(b, list.nextSibling);
  };
})();
