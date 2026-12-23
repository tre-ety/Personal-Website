/* Bookshelf: renders /bookshelf.json into the [data-shelf] section on /bookshelf.
   Data format (edit bookshelf.json by hand; nothing here needs to change):
   {
     "updated": "12 December 2026",          // shown under the lists; leave "" to hide
     "reading":    [ BOOK, ... ],             // "Reading now"
     "favourites": [ BOOK, ... ],             // "Keep going back to"
     "read":       [ BOOK, ... ]              // "Recently finished", newest first
     "university": [ { "year": "Third year (2025–26)",
                       "items": [ { "ref": "full citation", "summary": "1–2 sentences, own words", "module": "POL318 Dissertation", "url": "optional" } ] } ]
                                              // "Read at university": one collapsible block per year,
                                              // items grouped under a heading whenever "module" changes (keep them sorted by module)
   }
   BOOK = { "title": "Full title: subtitle", "author": "…", "summary": "what it is about, 1–2 sentences (optional)",
            "note": "one line on why I like it (optional)", "url": "link (optional)" }
   Summaries are written in our own words: never paste or lightly reword a publisher blurb, abstract or Wikipedia text.
   A list where no book has a note shows as a compact grid. Empty lists are left out; if every list is empty the page shows a short empty state.
   Search: a box above the lists filters books and university readings as you type (title, author, summary, note,
   citation, module, year; every word must match, accents and case ignored). ?q=… in the URL pre-fills it; Esc clears. */
(function () {
  'use strict';
  var root = document.querySelector('[data-shelf]');
  if (!root) return;

  var SECTIONS = [
    ['reading', 'Reading now'],
    ['favourites', 'Keep going back to'],
    ['read', 'Recently finished']
  ];

  function norm(s) { return (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[‘’]/g, "'"); }

  /* search index: groups of items that share a heading, so empty groups can hide */
  var groups = [], years = [], uniHead = [], searching = false;

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  }

  function book(b) {
    var li = el('li', 'book');
    var t = el('p', 'book-title');
    if (b.url && /^https?:\/\//.test(b.url)) {
      var a = el('a', 'text-link', b.title);
      a.href = b.url; a.target = '_blank'; a.rel = 'noopener';
      t.appendChild(a);
    } else {
      t.appendChild(document.createTextNode(b.title));
    }
    if (b.author) t.appendChild(el('span', 'book-by', b.author));
    li.appendChild(t);
    var body = el('div', 'book-body');
    if (b.summary) body.appendChild(el('p', 'book-sum', b.summary));
    if (b.note) body.appendChild(el('p', 'book-note', b.note));
    li.appendChild(body);
    return li;
  }

  function render(data) {
    root.textContent = '';
    var any = false;
    SECTIONS.forEach(function (s) {
      var list = (data[s[0]] || []).filter(function (b) { return b && b.title; });
      if (!list.length) return;
      any = true;
      var id = 'shelf-' + s[0];
      var h = el('h2', null, s[1]); h.id = id;
      var noted = list.some(function (b) { return b.note; });
      var ul = el('ul', noted ? 'shelf-list' : 'shelf-list shelf-grid'); ul.setAttribute('aria-labelledby', id);
      var g = { heads: [h, ul], items: [] };
      list.forEach(function (b) {
        var li = book(b); ul.appendChild(li);
        g.items.push({ el: li, text: norm([b.title, b.author, b.summary, b.note].join(' ')) });
      });
      groups.push(g);
      root.appendChild(h); root.appendChild(ul);
    });
    var uni = (data.university || []).filter(function (y) { return y && y.items && y.items.length; });
    if (uni.length) {
      any = true;
      var total = uni.reduce(function (n, y) { return n + y.items.length; }, 0);
      var uh = el('h2', null, 'Read at university'); uh.id = 'shelf-university';
      root.appendChild(uh);
      var intro = el('p', 'uni-intro', 'Four years at Queen Mary University of London, foundation year included: ' + total + ' books, papers and articles I read for seminars, essays and the dissertation, by year and module.');
      root.appendChild(intro);
      uniHead = [uh, intro];
      uni.forEach(function (y) {
        var d = el('details', 'uni-year');
        var sm = el('summary', 'expander');
        sm.appendChild(el('span', 'uni-year-name', y.year));
        var cnt = el('span', 'uni-count', y.items.length + ' readings');
        sm.appendChild(cnt);
        d.appendChild(sm);
        var yr = { el: d, count: cnt, total: y.items.length, groups: [] };
        years.push(yr);
        var mod = null, ul = null, g = null;
        y.items.forEach(function (it) {
          if (it.module !== mod || !ul) {
            mod = it.module;
            var hs = [];
            if (mod) { var h3 = el('h3', 'uni-module', mod); d.appendChild(h3); hs.push(h3); }
            ul = el('ul', 'uni-list'); d.appendChild(ul); hs.push(ul);
            g = { heads: hs, items: [] }; yr.groups.push(g);
          }
          var li = el('li', null, it.ref);
          if (it.url && /^https?:\/\//.test(it.url)) {
            li.appendChild(document.createTextNode(' '));
            var a = el('a', 'text-link', 'Link'); a.href = it.url; a.target = '_blank'; a.rel = 'noopener';
            a.setAttribute('aria-label', 'Link: ' + it.ref);   /* three hundred links all called "Link" say nothing read out of context */
            li.appendChild(a);
          }
          if (it.summary) li.appendChild(el('span', 'uni-sum', it.summary));
          ul.appendChild(li);
          g.items.push({ el: li, text: norm([it.ref, it.summary, it.module, y.year].join(' ')) });
        });
        root.appendChild(d);
      });
    }
    if (!any) {
      root.appendChild(el('p', 'shelf-empty', 'The shelf is being stocked. Check back soon, or send me a book to start it off.'));
    } else {
      if (data.updated) root.appendChild(el('p', 'shelf-note', 'Updated ' + data.updated + '. It changes as the reading does.'));
      addSearch();
    }
    root.removeAttribute('aria-busy');
  }

  function filterGroup(g, terms) {
    var shown = 0;
    g.items.forEach(function (it) {
      var ok = terms.every(function (t) { return it.text.indexOf(t) > -1; });
      it.el.hidden = !ok; if (ok) shown++;
    });
    g.heads.forEach(function (h) { h.hidden = !shown; });
    return shown;
  }

  function addSearch() {
    var box = el('div', 'shelf-search');
    var label = el('label', 'shelf-search-label', 'Search the shelf');
    label.htmlFor = 'shelf-q';
    var input = el('input', 'shelf-search-input');
    input.type = 'search'; input.id = 'shelf-q'; input.autocomplete = 'off'; input.spellcheck = false;
    input.placeholder = 'Title, author, topic or module code';
    input.setAttribute('enterkeyhint', 'search');
    var status = el('p', 'shelf-search-status'); status.id = 'shelf-q-status';
    status.setAttribute('role', 'status');
    input.setAttribute('aria-describedby', 'shelf-q-status');
    box.appendChild(label); box.appendChild(input); box.appendChild(status);
    var empty = el('p', 'shelf-empty shelf-nomatch'); empty.hidden = true;
    root.insertBefore(box, root.firstChild);
    box.parentNode.insertBefore(empty, box.nextSibling);

    var timer;
    function run() {
      var raw = input.value.trim(), terms = norm(raw).split(/\s+/).filter(Boolean);
      var on = terms.length > 0;
      if (on && !searching) years.forEach(function (y) { y.wasOpen = y.el.open; });
      var books = 0, uni = 0;
      groups.forEach(function (g) { books += filterGroup(g, terms); });
      years.forEach(function (y) {
        var n = 0;
        y.groups.forEach(function (g) { n += filterGroup(g, terms); });
        uni += n;
        y.el.hidden = !n;
        y.count.textContent = on ? n + ' of ' + y.total + ' readings' : y.total + ' readings';
        if (on) y.el.open = n > 0; else if (searching) y.el.open = !!y.wasOpen;
      });
      uniHead.forEach(function (h) { h.hidden = on && !uni; });
      searching = on;
      if (!on) { status.textContent = ''; empty.hidden = true; }
      else if (!books && !uni) {
        status.textContent = 'No matches.';
        empty.textContent = 'Nothing on the shelf matches “' + raw + '”. Try an author’s surname, one word from a title, or a module code such as POL251.';
        empty.hidden = false;
      } else {
        empty.hidden = true;
        var parts = [];
        if (books) parts.push(books + (books === 1 ? ' book' : ' books'));
        if (uni) parts.push(uni + (uni === 1 ? ' university reading' : ' university readings'));
        status.textContent = parts.join(' and ') + (books + uni === 1 ? ' matches.' : ' match.');
      }
      try {
        var u = new URL(location.href);
        if (on) u.searchParams.set('q', raw); else u.searchParams.delete('q');
        history.replaceState(null, '', u.pathname + u.search + u.hash);
      } catch (e) {}
    }
    input.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(run, 120); });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && input.value) { e.preventDefault(); input.value = ''; run(); }
      if (e.key === 'Enter') { e.preventDefault(); clearTimeout(timer); run(); }
    });
    var q = new URLSearchParams(location.search).get('q');
    if (q) { input.value = q; run(); }
  }

  /* bookshelf.html asks for the file early; if that did not work out, ask again */
  Promise.resolve(window.shelfData)
    .then(function (d) {
      return d || fetch('/bookshelf.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw 0; return r.json(); });
    })
    .then(render)
    .catch(function () {
      root.textContent = '';
      root.appendChild(el('p', 'shelf-empty', 'The shelf did not load. Refresh to try again.'));
      root.removeAttribute('aria-busy');
    });
})();
