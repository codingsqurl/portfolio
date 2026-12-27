(function () {
var tabs = Array.prototype.slice.call(document.querySelectorAll(".tabline .nav-links a"));
if (!document.body.dataset.page || !tabs.length || !window.Page || !canStop()) return;
function canStop() {
var asked = false;
window.addEventListener("tabchange", null, { get signal() { asked = true; } });
return asked;
}
var SWAPPED = ["#editor", "#agent", "#term", ".lualine"];
var PATIENCE = 4000;
function tabFor(url) {
return tabs.filter(function (a) { return a.origin === url.origin && a.pathname === url.pathname && !url.search; })[0];
}
function early(e) {
var link = e.target.closest && e.target.closest("a[href]");
if (!link || link.pathname === location.pathname || !tabFor(link)) return;
if (navigator.connection && navigator.connection.saveData) return;
window.Page.read(link.href).catch(function () { });
}
["pointerover", "touchstart", "focusin"].forEach(function (type) {
document.addEventListener(type, early, { passive: true });
});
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
else if (next) document.getElementById("links").before(next);
});
document.body.dataset.page = page.body.dataset.page;
window.scrollTo({ top: 0, behavior: "instant" });
window.Page.start();
}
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
var count = 0;
var places = {};
var shown = { path: location.pathname, id: null };
var trip = 0;
function mark(y) {
history.scrollRestoration = "manual";
history.replaceState({ tab: shown.id, y: y }, "");
}
function go(url, y, before) {
var mine = ++trip;
var tab = tabFor(url);
light(tab);
var late = new Promise(function (done, fail) { setTimeout(fail, PATIENCE); });
Promise.race([window.Page.read(url.href), late]).then(function (page) {
if (mine !== trip) return;
if (!page.body.dataset.page || !sameVersion(page)) throw new Error("not a page this can show");
describe(page);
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
trip++;
light(tabFor(url));
if (state.tab) window.scrollTo({ top: y, behavior: "instant" });
return;
}
if (tabFor(url)) go(url, y); else location.reload();
});
window.addEventListener("pagehide", function () { if (shown.id !== null) mark(window.scrollY); });
if (history.state && history.state.tab) {
shown.id = history.state.tab;
history.scrollRestoration = "manual";
window.scrollTo({ top: history.state.y, behavior: "instant" });
}
})();
