// The site's two colour schemes: "rasta" (green, gold and red) and "quiet" (greys). The colours
// themselves are at the top of style.css; this only says which set is on, and remembers it.
//
// The server puts this file inside every page, above the styles (Server.java, finish), so
// the right colours are there the first time anything is drawn. Keep it short.
//
// It also takes the terminal page's intro away if it has already played (see the end).
//
// The choice is kept in this browser and sent nowhere. If the browser won't keep it (some
// private windows won't), the site is rasta.

(function () {
  var KEY = "colorscheme";
  var root = document.documentElement;
  // The phone browser's own bar: the same as the top bar (--nv-pane in style.css).
  var BROWSER_BAR = { rasta: "#0e0e0e", quiet: "#0f0f0f" };

  function saved() {
    try { return localStorage.getItem(KEY); } catch (e) { return null; }
  }

  // Which one is on, for screen readers. The buttons are in the links pane.
  function mark() {
    document.querySelectorAll(".scheme button").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.dataset.scheme === root.dataset.colorscheme));
    });
  }

  function show(name) {
    name = name === "quiet" ? "quiet" : "rasta";
    if (root.dataset.colorscheme === name) return;
    root.dataset.colorscheme = name;
    var bar = document.querySelector('meta[name="theme-color"]');
    if (bar) bar.content = BROWSER_BAR[name];
    mark();
    // The drawings (motion.js, ascii.js, network.js) hear this and use the new colours.
    window.dispatchEvent(new Event("colorscheme"));
  }

  // Someone chose one: a button, or typing :colorscheme to the agent (motion.js).
  window.setColorscheme = function (name) {
    try { localStorage.setItem(KEY, name); } catch (e) { /* it still changes this page */ }
    show(name);
    var said = document.querySelector(".scheme-said");
    if (said) said.textContent = "colorscheme " + root.dataset.colorscheme;
  };

  show(saved());
  document.addEventListener("DOMContentLoaded", mark);
  document.addEventListener("click", function (e) {
    var button = e.target.closest && e.target.closest("[data-scheme]");
    if (!button) return;
    var name = button.dataset.scheme;
    if (name === "other") name = root.dataset.colorscheme === "quiet" ? "rasta" : "quiet";
    window.setColorscheme(name);
  });
  // Changed in another tab, or on another page before coming back to this one.
  window.addEventListener("storage", function (e) { if (e.key === KEY) show(e.newValue); });
  window.addEventListener("pageshow", function (e) { if (e.persisted) show(saved()); });

  // The terminal's intro plays once a visit (firstTime, in motion.js). After that, or for an
  // address with a #, its cover must never be drawn, not even for a moment, so this is here
  // rather than in motion.js, which runs too late for that. style.css hides the cover.
  var played = true;
  try { played = !!sessionStorage.getItem("played-terminal"); } catch (e) { /* then it never plays */ }
  if (played || location.hash) root.classList.add("intro-played");
})();
