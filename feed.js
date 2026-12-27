/* Runs only when someone opens /feed.xml in a browser (feed readers never run it). It swaps the raw XML for the
   Writing page, re-headed as "follow this feed", so visitors get the site's nav, clickable posts and a copy button.
   The page is taken live from /writing, so it never drifts from the site. If anything fails, feed.css still styles
   the XML. The XML itself is untouched for readers. */
(function () {
  var XHTML = 'http://www.w3.org/1999/xhtml';
  var FEED = 'https://jiomiguelong.uk/feed.xml';

  function build() {
    fetch('/writing', { credentials: 'same-origin' }).then(function (r) {
      if (!r.ok) throw new Error(r.status);
      return r.text();
    }).then(function (text) {
      var page = new DOMParser().parseFromString(text, 'text/html');
      page.title = 'Follow Jio Miguel Ong’s writing by RSS';

      // The opener: say what this page is and give the one action that matters
      var head = page.querySelector('.page-head .shell');
      if (head) {
        head.innerHTML =
          '<h1 class="display">Follow by RSS.</h1>' +
          '<p class="lede">This is the RSS feed for my writing. Copy its address into a feed reader such as Feedly, ' +
          'Inoreader, NetNewsWire or Readwise Reader, and new pieces arrive there on their own.</p>' +
          '<div class="list-follow" style="margin-top: 30px; padding-bottom: 0">' +
          '<button type="button" class="btn btn-lead" data-copy="' + FEED + '">' +
          '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M10.5 3.5v-.5A1.5 1.5 0 0 0 9 1.5H3A1.5 1.5 0 0 0 1.5 3v6A1.5 1.5 0 0 0 3 10.5h.5"/></svg>' +
          '<span>Copy feed address</span></button>' +
          '<small>jiomiguelong.uk/feed.xml</small></div>';
      }
      var follow = page.querySelector('.shell.list-follow');   // Writing's own copy, under the list
      if (follow) follow.remove();
      var list = page.querySelector('#post-list');
      if (list) list.setAttribute('aria-label', 'Everything in the feed');

      // Scripts parsed by DOMParser never run; drop them and add shared.js back once the page is in place
      [].forEach.call(page.querySelectorAll('script'), function (s) { s.remove(); });

      // In an XML document createElement makes plain XML nodes (no .style or .dataset), which breaks shared.js
      document.createElement = function (name) { return document.createElementNS(XHTML, name); };

      var root = document.importNode(page.documentElement, true);
      document.replaceChild(root, document.documentElement);
      var js = document.createElementNS(XHTML, 'script');
      js.setAttribute('src', '/shared.js');
      document.querySelector('body').appendChild(js);
    }).catch(function () { /* keep the CSS-styled XML */ });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build);
  else build();
})();
