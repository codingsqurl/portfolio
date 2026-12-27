// Instant tabs. Clicking a tab (or any link to one of the tabs' pages) swaps the page's content
// in place, so nothing has to load again and the bars round the edge never blink.
//
// It's still a normal site underneath. Every page has its own address and works on its own, and
// anything this can't do well is left to the browser as a full load: other sites, new tabs, the
// :terminal page, a page that won't fetch, or one from a newer version of the site than this one.
//
// What stays: the tabs, the links, the email bar and the cookie banner. What's swapped: the
// editor, the agent, the terminal (only the home page has one) and the statusline.

(function () {
  var tabs = Array.prototype.slice.call(document.querySelectorAll(".tabline .nav-links a"));
  if (!document.body.dataset.page || !tabs.length || !window.Page || !canStop()) return;

  // Older browsers can't switch a page's listeners off again (they never look at "signal"), so
  // they'd pile up. Those get full loads.
  function canStop() {
    var asked = false;
    window.addEventListener("tabchange", null, { get signal() { asked = true; } });
    return asked;
  }

  var SWAPPED = ["#editor", "#agent", "#term", ".lualine"];
  var PATIENCE = 4000; // milliseconds to wait for a page before leaving it to the browser

  // The tab a link goes to, or undefined if it isn't one of them.
  function tabFor(url) {
    return tabs.filter(function (a) { return a.origin === url.origin && a.pathname === url.pathname && !url.search; })[0];
  }

  // ----- Getting a page early -----
  // Pointing at a tab, touching it or reaching it with the keyboard fetches its page, so it's
  // usually here before the click.
  function early(e) {
    var link = e.target.closest && e.target.closest("a[href]");
    if (!link || link.pathname === location.pathname || !tabFor(link)) return;
    if (navigator.connection && navigator.connection.saveData) return;
    window.Page.read(link.href).catch(function () { /* the click will try again */ });
  }
  ["pointerover", "touchstart", "focusin"].forEach(function (type) {
    document.addEventListener(type, early, { passive: true });
  });

  // ----- Swapping -----
  // A page from a newer version of the site has other styles or scripts than the ones running.
  function sameVersion(page) {
    var parts = function (doc) {
      return Array.prototype.map.call(doc.querySelectorAll("head style, head script[src][defer]"), function (el) {
        return el.getAttribute("src") || el.textContent;
      }).join("\n");
    };
    return parts(page) === parts(document);
  }

  function swap(page) {
    window.Page.stop();
    SWAPPED.forEach(function (what) {
      var old = document.querySelector(what), next = page.querySelector(what);
      if (next) next = document.importNode(next, true);
      if (old && next) old.replaceWith(next);
      else if (old) old.remove();
      else if (next) document.getElementById("links").before(next); // the terminal, back on the home page
    });
    document.body.dataset.page = page.body.dataset.page;
    window.scrollTo({ top: 0, behavior: "instant" });
    window.Page.start();
  }

  // What the page says about itself. (Not theme-color: that follows the colour scheme.)
  function describe(page) {
    document.title = page.title;
    page.head.querySelectorAll('link[rel="canonical"], meta[name="description"], meta[property^="og:"]').forEach(function (el) {
      var key = el.rel ? 'link[rel="canonical"]' : el.name ? 'meta[name="' + el.name + '"]' : 'meta[property="' + el.getAttribute("property") + '"]';
      var mine = document.head.querySelector(key);
      if (mine) mine.replaceWith(document.importNode(el));
    });
  }

  function light(tab) {
    tabs.forEach(function (a) {
      if (a === tab) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
  }

  // A full load would start the keyboard at the top and read out the new page's title. So the
  // focus goes to the new page's content, and this says the title.
  var said = document.createElement("p");
  said.className = "visually-hidden";
  said.setAttribute("role", "status");
  document.body.appendChild(said);
  function arrive() {
    var editor = document.getElementById("editor");
    editor.tabIndex = -1;
    editor.focus({ preventScroll: true });
    said.textContent = document.title;
  }

  // ----- History -----
  // Each place in the tab's history has a number, and "places" is how far down it was left. The
  // browser's own way of putting the scroll back runs before the page has been swapped, so
  // it's turned off for these.
  var count = 0;
  var places = {};
  var shown = { path: location.pathname, id: null };
  var trip = 0; // goes up with each move, so a slow page can't replace a newer one

  function mark(y) {
    history.scrollRestoration = "manual";
    history.replaceState({ tab: shown.id, y: y }, "");
  }

  // Shows the page at url. before() changes the address, once it's certain the page can be shown.
  function go(url, y, before) {
    var mine = ++trip;
    var tab = tabFor(url);
    light(tab); // straight away, so a click always shows
    var late = new Promise(function (done, fail) { setTimeout(fail, PATIENCE); });
    Promise.race([window.Page.read(url.href), late]).then(function (page) {
      if (mine !== trip) return;
      if (!page.body.dataset.page || !sameVersion(page)) throw new Error("not a page this can show");
      describe(page); // first, so the browser's history gets the right title
      if (before) before();
      shown.path = url.pathname;
      swap(page);
      var target = url.hash && document.getElementById(decodeURIComponent(url.hash.slice(1)));
      if (y) window.scrollTo({ top: y, behavior: "instant" });
      else if (target) target.scrollIntoView({ behavior: "instant" });
      arrive();
      window.dispatchEvent(new Event("tabchange"));
    }).catch(function () {
      if (mine !== trip) return;
      if (before) location.href = url.href; else location.reload();
    });
  }

  document.addEventListener("click", function (e) {
    var link = e.target.closest && e.target.closest("a[href]");
    if (!link || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if ((link.target && link.target !== "_self") || link.hasAttribute("download")) return;
    if (link.pathname === location.pathname || !tabFor(link)) return;
    e.preventDefault();
    var url = new URL(link.href);
    go(url, 0, function () {
      if (shown.id === null) shown.id = ++count + "-" + Date.now();
      places[shown.id] = window.scrollY;
      mark(window.scrollY);
      shown.id = ++count + "-" + Date.now();
      history.pushState({ tab: shown.id, y: 0 }, "", url.href);
      history.scrollRestoration = "manual";
    });
  });

  window.addEventListener("popstate", function (e) {
    var url = new URL(location.href);
    var state = e.state || {};
    if (shown.id !== null) places[shown.id] = window.scrollY;
    shown.id = state.tab || null;
    var y = places[shown.id] == null ? state.y || 0 : places[shown.id];
    if (url.pathname === shown.path) {
      // Another place on the page that's open, or back to it before the next one was shown.
      trip++;
      light(tabFor(url));
      if (state.tab) window.scrollTo({ top: y, behavior: "instant" });
      return;
    }
    if (tabFor(url)) go(url, y); else location.reload();
  });

  // A reload, or coming back from another site: this runs again from the start, so the place is
  // kept with the history itself.
  window.addEventListener("pagehide", function () { if (shown.id !== null) mark(window.scrollY); });
  if (history.state && history.state.tab) {
    shown.id = history.state.tab;
    history.scrollRestoration = "manual";
    window.scrollTo({ top: history.state.y, behavior: "instant" });
  }
})();
