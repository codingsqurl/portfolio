(function () {
var GA_ID = "G-XXXXXXXXXX";
var CONSENT_COOKIE = "cookie_consent";
var ONE_YEAR = 60 * 60 * 24 * 365;
var gaConfigured = /^G-[A-Z0-9]+$/.test(GA_ID) && GA_ID !== "G-XXXXXXXXXX";
var gaLoaded = false;
function readCookie(name) {
var match = document.cookie.match(new RegExp("(?:^|; )" + name + "=([^;]*)"));
return match ? decodeURIComponent(match[1]) : null;
}
function writeCookie(name, value, maxAge) {
var secure = location.protocol === "https:" ? "; Secure" : "";
document.cookie = name + "=" + encodeURIComponent(value) +
"; Max-Age=" + maxAge + "; Path=/; SameSite=Lax" + secure;
}
function removeGoogleCookies() {
var host = location.hostname;
var parent = host.split(".").slice(-2).join(".");
document.cookie.split("; ").forEach(function (pair) {
var name = pair.split("=")[0];
if (name.indexOf("_ga") !== 0) return;
[null, host, "." + host, "." + parent].forEach(function (domain) {
document.cookie = name + "=; Max-Age=0; Path=/" + (domain ? "; Domain=" + domain : "");
});
});
}
function loadAnalytics() {
if (!gaConfigured || gaLoaded) return;
gaLoaded = true;
window["ga-disable-" + GA_ID] = false;
var script = document.createElement("script");
script.async = true;
script.src = "https://www.googletagmanager.com/gtag/js?id=" + GA_ID;
document.head.appendChild(script);
window.dataLayer = window.dataLayer || [];
window.gtag = function () { window.dataLayer.push(arguments); };
window.gtag("js", new Date());
window.gtag("config", GA_ID);
}
function stopAnalytics() {
if (gaConfigured) window["ga-disable-" + GA_ID] = true;
removeGoogleCookies();
}
var banner = null;
function buildBanner() {
banner = document.createElement("div");
banner.className = "cookie-banner";
banner.setAttribute("role", "dialog");
banner.setAttribute("aria-live", "polite");
banner.setAttribute("aria-label", "Cookie consent");
banner.innerHTML =
'<p class="cookie-text">I use Google Analytics cookies to see how many people visit and ' +
'which pages they look at. Nothing is sold or used for ads. OK with that?</p>' +
'<div class="cookie-actions">' +
'<button type="button" class="button cookie-decline">Decline</button>' +
'<button type="button" class="button cookie-accept">Accept</button>' +
"</div>";
banner.querySelector(".cookie-accept").addEventListener("click", function () {
choose("granted");
});
banner.querySelector(".cookie-decline").addEventListener("click", function () {
choose("denied");
});
document.body.appendChild(banner);
}
function showBanner(moveFocus) {
if (!banner) buildBanner();
banner.hidden = false;
if (moveFocus) banner.querySelector(".cookie-accept").focus({ preventScroll: true });
var gsap = window.gsap;
if (gsap) {
gsap.fromTo(banner, { y: lessMotion() ? 0 : 24, opacity: 0 },
{ y: 0, opacity: 1, duration: 0.5, delay: moveFocus ? 0 : 0.6, ease: "expo.out", overwrite: true });
}
}
function hideBanner() {
if (!banner) return;
var gsap = window.gsap;
if (!gsap) {
banner.hidden = true;
return;
}
gsap.to(banner, {
y: lessMotion() ? 0 : 16, opacity: 0, duration: 0.25, ease: "power2.in", overwrite: true,
onComplete: function () { banner.hidden = true; }
});
}
function lessMotion() {
return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
function choose(choice) {
writeCookie(CONSENT_COOKIE, choice, ONE_YEAR);
hideBanner();
if (choice === "granted") loadAnalytics();
else stopAnalytics();
}
function start() {
if (!gaConfigured) return;
var saved = readCookie(CONSENT_COOKIE);
if (saved === "granted") loadAnalytics();
else if (saved !== "denied") showBanner(false);
showSettingsLinks();
window.addEventListener("tabchange", showSettingsLinks);
document.addEventListener("click", function (event) {
if (!event.target.closest("[data-cookie-settings]")) return;
event.preventDefault();
showBanner(true);
});
}
function showSettingsLinks() {
document.querySelectorAll("[data-cookie-settings]").forEach(function (el) { el.hidden = false; });
}
if (document.readyState === "loading") {
document.addEventListener("DOMContentLoaded", start);
} else {
start();
}
})();
