function startPage(life) {
var listen = life.listen;
var MOVED = { "#work": "work", "#activity": "activity", "#contact": "contact" };
if (document.body.getAttribute("data-page") === "home" && MOVED[location.hash]) {
location.replace(MOVED[location.hash]);
return;
}
if (!window.gsap) return;
var gsap = window.gsap;
var ARRIVE = "expo.out";
var MOTION_OK = "(prefers-reduced-motion: no-preference)";
var LESS_MOTION = "(prefers-reduced-motion: reduce)";
var MOUSE = "(hover: hover) and (pointer: fine)";
var $ = function (selector, scope) { return (scope || document).querySelector(selector); };
var $$ = function (selector, scope) {
return Array.prototype.slice.call((scope || document).querySelectorAll(selector));
};
function editorBottom() {
var mail = document.querySelector(".mail-bar");
var mailH = mail ? mail.offsetHeight : 0;
var term = document.getElementById("term");
if (term && window.innerWidth >= 900) {
var style = getComputedStyle(term);
if (style.position === "fixed" && style.display !== "none") return term.getBoundingClientRect().top - mailH;
}
var ll = document.querySelector(".lualine");
return window.innerHeight - (ll ? ll.offsetHeight : 0) - mailH;
}
var SOON = 600;
var waiting = [];
var line = null;
function onFirstView(el, fn, lift, prepare) {
if (!el || !("IntersectionObserver" in window)) return;
lift = lift == null ? 40 : lift;
if (prepare) soon(el, prepare);
watch(el, fn, lift);
}
function soon(el, fn) {
if (!("IntersectionObserver" in window)) { fn(); return; }
var one = watch(el, fn, -SOON);
if (window.requestIdleCallback) requestIdleCallback(one.run);
}
function watch(el, fn, lift) {
var one = {
look: function () {
if (one.eye) one.eye.disconnect();
if (line === null) line = editorBottom();
var below = Math.round(line - lift - window.innerHeight);
one.eye = new IntersectionObserver(function (entries) {
if (entries[entries.length - 1].isIntersecting) one.run();
}, { rootMargin: "100000px 0px " + below + "px 0px" });
one.eye.observe(el);
},
run: function () {
var at = waiting.indexOf(one);
if (at < 0) return;
waiting.splice(at, 1);
one.eye.disconnect();
fn();
}
};
waiting.push(one);
one.look();
return one;
}
life.atEnd(function () { waiting.splice(0).forEach(function (one) { one.eye.disconnect(); }); });
listen(window, "resize", function () {
line = null;
waiting.forEach(function (one) { one.look(); });
});
function playTheRest() { waiting.slice().forEach(function (one) { one.run(); }); }
function firstTime(name) {
try {
if (sessionStorage.getItem("played-" + name)) return false;
sessionStorage.setItem("played-" + name, "1");
return true;
} catch (e) { return false; }
}
function cssColour(name) {
return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}
var mm = gsap.matchMedia();
var isHome = !!$(".hero");
var isTerminal = document.body.classList.contains("term-page");
var isIde = document.body.classList.contains("ide");
var PAGES = {
home: { href: "./", file: "README.md" },
work: { href: "work", file: "work.md" },
activity: { href: "activity", file: "activity.md" },
resume: { href: "resume", file: "resume.md" },
contact: { href: "contact", file: "contact.md" }
};
var here = document.body.getAttribute("data-page");
function readPage(name) {
return name === here ? Promise.resolve(document) : window.Page.read(PAGES[name].href);
}
if (isTerminal) {
var termTabs = $(".tabline .nav-links");
if (termTabs) termTabs.scrollLeft = termTabs.scrollWidth;
}
var heroStarted = false;
var ideIntroWanted = false;
function startHero() {
if (heroStarted) return;
heroStarted = true;
ideIntro();
}
var intro = $(".ascii-intro");
var introPlaying = false;
var afterIntroQueue = [];
function afterIntro(fn) {
if (introPlaying) afterIntroQueue.push(fn);
else fn();
}
var playSession = false;
if (isTerminal) {
var again = location.hash === "#run";
playSession = firstTime("terminal") || again;
if (again) history.replaceState(null, "", location.pathname + location.search);
}
if (intro) {
var lessMotion = window.matchMedia(LESS_MOTION).matches;
if (!window.Ascii || !playSession || again || location.hash) {
intro.remove();
} else {
introPlaying = true;
playIntro(intro, lessMotion ? "still" : "full");
}
}
function playIntro(intro, mode) {
var A = window.Ascii;
var root = document.documentElement;
var canvas = document.createElement("canvas");
canvas.className = "ascii-intro-canvas";
intro.appendChild(canvas);
if (mode !== "still") {
var hint = document.createElement("p");
hint.className = "ascii-intro-hint";
hint.textContent = window.matchMedia("(pointer: coarse)").matches ? "tap to skip" : "esc / click to skip";
intro.appendChild(hint);
}
root.classList.add("ascii-intro-live", "ascii-intro-lock");
if ("scrollRestoration" in history) history.scrollRestoration = "manual";
window.scrollTo({ top: 0, behavior: "instant" });
var phone = window.matchMedia("(max-width: 640px)").matches;
var SIZES = [7, 9, 12, 16];
var size = 0;
var grid = A.Grid(canvas, function (W) { return SIZES[size]; }, phone ? 1.5 : 2);
grid.bloom = 0.6;
var FIT = phone ? 1 : 0.94;
var START = phone ? { x: 0.41, y: 0.4, z: 1.45 } : { x: 0.45, y: 0.37, z: 1.25 };
var cube = A.Cube();
var sq = null;
var done = false;
var master = null;
var pace = 1;
var st = { boot: 0, face: 0, zoom: 0, lean: 0, wipe: 0, wiping: false };
var BOOT = 0.9;
var TYPE_AT = 0.7;
var MOVES = 10;
var MOVES_AT = 1.35;
var TURN = 0.18, GAP = 0.06;
var SOLVED = MOVES_AT + MOVES * (TURN + GAP);
var FACE = 0.6;
var HOLD = 0.45;
var ZOOM = 1.5;
var WIPE = 0.6;
var ZOOM_AT = SOLVED + FACE + HOLD;
var rand = A.seeded(1931);
var keys = [];
for (var tk = TYPE_AT; tk < SOLVED - 0.1; tk += 0.06 + rand() * 0.07) {
keys.push(tk);
if (rand() < 0.1) tk += 0.22;
}
function pressed(t, side) {
for (var i = keys.length - 1; i >= 0; i--) {
if (keys[i] <= t && i % 2 === side) return Math.exp(-(t - keys[i]) / 0.07);
}
return 0;
}
var BLINKS = [2.2, 3.9];
function blink(t) {
for (var i = 0; i < BLINKS.length; i++) {
var d = t - BLINKS[i];
if (d >= 0 && d < 0.16) return Math.sin(d / 0.16 * Math.PI);
}
return 0;
}
var SLOW = 40;
var slow = 0;
var cost = 0;
var ticked = 0;
var drew = false;
function keepUp(ms) {
cost = ms;
slow = ms > SLOW ? slow + 1 : 0;
if (slow < 2 || size === SIZES.length - 1) return;
slow = 0;
size++;
grid.bloom = 0;
grid.maxDpr = 1;
grid.resize();
}
var lastDraw = -1;
function render(force) {
if (force === true) { draw(gsap.ticker.time); return; }
var clock = performance.now();
if (drew) keepUp(clock - ticked);
ticked = clock;
drew = clock - lastDraw >= Math.max(1000 / 31, cost > SLOW ? cost * 2 : 0);
if (!drew) return;
lastDraw = clock;
draw(gsap.ticker.time);
}
function draw(now) {
var t = master ? master.time() : 0;
var pL = 0, pR = 0;
if (master && t < SOLVED) { pL = pressed(t, 0); pR = pressed(t, 1); }
var wob = mode === "still" ? 0 : 1 - st.face;
cube.rx = (-26 + Math.sin(now * 1.3) * 5 * wob) * (1 - st.face);
cube.ry = (-36 + Math.sin(now * 0.9) * 7 * wob) * (1 - st.face);
var Z = A.coverZoom(grid.W, grid.H, FIT);
var e = st.zoom;
var z = START.z * Math.pow(Z / START.z, e);
var target = A.SPOT.cube;
var state = {
fit: FIT,
cam: {
x: target.x - (target.x - START.x) * (1 - e) * START.z / z,
y: target.y - (target.y - START.y) * (1 - e) * START.z / z,
z: z
},
pawL: pL,
pawR: pR,
bob: (pL + pR) * 0.0035 - st.lean * 0.012,
blink: mode === "still" ? 0 : blink(t),
glow: mode === "still" ? 0.3 : 0.25 + 0.6 * Math.max(pL, pR) * (1 - st.lean)
};
var data = grid.sample(function (ctx, W, H) {
if (mode !== "flash") A.drawScene(ctx, W, H, sq, cube, state);
});
grid.paint(data, {
t: mode === "still" ? 0 : now,
ambient: 0.5,
shimmer: mode === "full",
boot: st.boot,
wipe: st.wiping ? st.wipe : null,
bg: st.wiping ? "#000000" : null
});
}
function onResize() {
grid.resize();
if (!master || master.paused()) render(true);
}
window.addEventListener("resize", onResize);
function wipeTo(tl, at) {
tl.call(function () {
st.wiping = true;
intro.classList.add("is-wiping");
}, null, at)
.fromTo(st, { wipe: 0 }, { wipe: 1, duration: WIPE, ease: "power1.in", immediateRender: false }, at)
.call(startHero, null, at + WIPE * 0.2);
}
function build() {
master = gsap.timeline({ onComplete: finish });
master.timeScale(pace);
if (mode === "flash") {
st.boot = 1;
wipeTo(master, 0.15);
return;
}
master.to(st, { boot: 1, duration: BOOT, ease: "none" }, 0);
moves.forEach(function (move, n) {
var turn = { a: 0 };
master.to(turn, {
a: 90 * move.dir,
duration: TURN,
ease: "power2.inOut",
onStart: function () { cube.turning = move; },
onUpdate: function () { cube.angle = turn.a; },
onComplete: function () { cube.bake(move); }
}, MOVES_AT + n * (TURN + GAP));
});
master.to(st, { face: 1, duration: FACE, ease: "power2.inOut" }, SOLVED)
.to(st, { lean: 1, duration: 0.45, ease: "back.out(2)" }, SOLVED + 0.05)
.to(st, { zoom: 1, duration: ZOOM, ease: "sine.inOut" }, ZOOM_AT);
wipeTo(master, ZOOM_AT + ZOOM);
}
var moves = mode === "still" ? [] : cube.scramble(MOVES, Math.random);
if (mode === "still") {
st.boot = 1;
A.loadSquirrel().then(function (s) { sq = s; }, function () { })
.then(function () {
if (done) return;
render(true);
gsap.to(intro, { opacity: 0, duration: 0.5, delay: 1.6, ease: "none", onComplete: finish });
});
} else {
gsap.ticker.add(render);
if (mode === "flash") {
build();
} else {
var gaveUp = gsap.delayedCall(2.5, function () { mode = "flash"; build(); });
A.loadSquirrel().then(function (s) {
if (done || mode === "flash") return;
gaveUp.kill();
sq = s;
build();
}, function () {
if (done || mode === "flash") return;
gaveUp.kill();
mode = "flash";
build();
});
}
}
function hurry(speed) {
if (done) return;
if (mode === "still") { finish(); return; }
if (pace >= speed) return;
pace = speed;
if (master) gsap.to(master, { timeScale: speed, duration: 0.4, ease: "sine.in" });
}
function onWheel(e) {
e.preventDefault();
if (e.deltaY > 0) hurry(3);
}
var lastY = null;
function onTouchStart(e) { lastY = e.touches[0].clientY; }
function onTouchMove(e) {
e.preventDefault();
var y = e.touches[0].clientY;
if (lastY !== null && lastY - y > 4) hurry(3);
lastY = y;
}
function onClick() { hurry(6); }
var KEYS = { ArrowDown: 1, PageDown: 1, " ": 1, End: 1, Enter: 1 };
function onKey(e) {
if (e.key === "Escape" || e.key === "Tab") {
hurry(6);
return;
}
if (!(e.key in KEYS)) return;
e.preventDefault();
hurry(3);
}
window.addEventListener("wheel", onWheel, { passive: false });
window.addEventListener("touchstart", onTouchStart, { passive: true });
window.addEventListener("touchmove", onTouchMove, { passive: false });
window.addEventListener("keydown", onKey);
intro.addEventListener("click", onClick);
function finish() {
if (done) return;
done = true;
if (mode !== "still") startHero();
gsap.ticker.remove(render);
if (master) master.kill();
window.removeEventListener("wheel", onWheel);
window.removeEventListener("touchstart", onTouchStart);
window.removeEventListener("touchmove", onTouchMove);
window.removeEventListener("keydown", onKey);
window.removeEventListener("resize", onResize);
intro.remove();
root.classList.remove("ascii-intro-lock");
introPlaying = false;
afterIntroQueue.splice(0).forEach(function (fn) { fn(); });
}
}
var chipList = $(".chips");
if (chipList && "IntersectionObserver" in window) {
document.documentElement.classList.add("chips-wait");
var chipWatch = new IntersectionObserver(function (entries) {
if (entries.some(function (e) { return e.isIntersecting; })) {
chipList.classList.add("lit");
chipWatch.disconnect();
}
}, { threshold: 0.33 });
chipWatch.observe(chipList);
life.atEnd(function () { chipWatch.disconnect(); });
}
var clock = $(".nav-clock");
if (clock) {
var pad = function (n) { return String(n).padStart(2, "0"); };
var showTime = function () {
var d = new Date();
clock.textContent = pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds());
};
showTime();
var ticking = setInterval(showTime, 1000);
life.atEnd(function () { clearInterval(ticking); });
listen(document, "visibilitychange", function () {
clearInterval(ticking);
if (document.hidden) return;
showTime();
ticking = setInterval(showTime, 1000);
});
}
function remembered(key, fallback) {
try { return localStorage.getItem(key) || fallback; } catch (e) { return fallback; }
}
function remember(key, value) {
try { localStorage.setItem(key, value); } catch (e) { }
}
function viewToggle(name, apply, fallback) {
var box = $('.view-toggle[data-toggle="' + name + '"]');
if (!box) return;
var buttons = $$("button", box);
var choose = function (view, keep) {
if (!buttons.some(function (b) { return b.dataset.view === view; })) view = fallback;
buttons.forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.view === view)); });
apply(view);
if (keep) remember("view-" + name, view);
};
buttons.forEach(function (b) {
b.addEventListener("click", function () { choose(b.dataset.view, true); });
});
box.hidden = false;
choose(remembered("view-" + name, fallback), false);
}
var projectGrid = $("#work .card-grid");
if (projectGrid) {
viewToggle("projects", function (view) { projectGrid.classList.toggle("is-list", view === "list"); }, "list");
}
var YEAR = ".github-panel .contrib:not(.overview):not(.activity):not(.projects)";
var yearFigure = $(YEAR);
var cubeCanvas = $(".hero-cube");
if (cubeCanvas && window.Ascii) {
readPage("activity").then(function (doc) {
var dayLevels = $$(YEAR + " svg rect", doc).map(function (r) {
return Number(((r.getAttribute("class") || "").match(/contrib-l(\d)/) || [0, 0])[1]);
});
if (!dayLevels.length) throw new Error("no days in the graph");
if (life.over) return;
life.atEnd(window.Ascii.heroCube(cubeCanvas, dayLevels).stop);
}).catch(function () { cubeCanvas.remove(); });
}
var sky = yearFigure && skyline(yearFigure);
if (sky) {
viewToggle("graph", function (view) {
yearFigure.classList.toggle("is-3d", view !== "2d");
yearFigure.classList.toggle("is-ascii", view === "ascii");
sky.show(view === "2d" ? false : view);
}, "3d");
}
function darken(hex, f) {
var n = parseInt(hex.slice(1), 16);
var c = [n >> 16, (n >> 8) & 255, n & 255].map(function (v) { return Math.round(v * f); });
return "rgb(" + c.join(",") + ")";
}
function paintBlocks(ctx, blocks) {
blocks.forEach(function (block) {
block.faces.forEach(function (f) {
ctx.fillStyle = f.colour;
ctx.beginPath();
f.points.forEach(function (pt, i) { if (i) ctx.lineTo(pt[0], pt[1]); else ctx.moveTo(pt[0], pt[1]); });
ctx.closePath();
ctx.fill();
});
});
}
function inside(x, y, pts) {
var is = false;
for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) {
if ((pts[i][1] > y) !== (pts[j][1] > y) &&
x < (pts[j][0] - pts[i][0]) * (y - pts[i][1]) / (pts[j][1] - pts[i][1]) + pts[i][0]) is = !is;
}
return is;
}
function blockAt(blocks, x, y) {
for (var i = blocks.length - 1; i >= 0; i--) {
if (blocks[i].faces.some(function (f) { return inside(x, y, f.points); })) return blocks[i];
}
return null;
}
function projectBars(figure) {
var cells = $$(".contrib-scroll rect", figure);
var canvas = document.createElement("canvas");
var ctx = canvas.getContext && canvas.getContext("2d");
if (!cells.length || !ctx) return null;
var months = cells.map(function (c) { return Number(c.dataset.month); });
var from = Math.min.apply(null, months);
var cols = Math.max.apply(null, months) - from + 1;
var rows = 1 + Math.max.apply(null, cells.map(function (c) { return Number(c.dataset.row); }));
var most = Math.max.apply(null, cells.map(function (c) { return Number(c.dataset.count); }));
var TALL = 4.2, HALF = 0.36;
var bars = cells.map(function (c) {
var n = Number(c.dataset.count);
return {
cell: c, n: n,
x: Number(c.dataset.month) - from - (cols - 1) / 2,
z: Number(c.dataset.row) - (rows - 1) / 2,
h: n ? Math.max(0.15, TALL * n / most) : 0.04,
label: $("title", c).textContent
};
});
var DIM;
function pickColours() {
DIM = cssColour("--nv-dim");
bars.forEach(function (b) {
var colour = b.n ? getComputedStyle(b.cell).getPropertyValue("--bar").trim() : cssColour("--day-0");
b.top = darken(colour, 1);
b.light = darken(colour, 0.78);
b.dark = darken(colour, 0.58);
});
}
pickColours();
var NAMES = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
var wrap = document.createElement("div");
wrap.className = "contrib-3d";
canvas.className = "can-turn";
canvas.tabIndex = 0;
canvas.setAttribute("role", "img");
canvas.setAttribute("aria-label", "The same graph as 3D bars. The arrow keys turn it.");
wrap.appendChild(canvas);
var hint = document.createElement("p");
hint.className = "projects-hint";
hint.setAttribute("aria-live", "polite");
hint.textContent = "Drag to turn it.";
wrap.appendChild(hint);
var flat = $(".contrib-scroll", figure);
flat.parentNode.insertBefore(wrap, flat.nextSibling);
var yaw = -0.55, pitch = 0.5;
var reach = Math.hypot(cols / 2, rows / 2) + 0.4;
var drawn = [], queued = false, turned = [];
var near = false;
soon(wrap, function () { near = true; render(); });
function render() {
queued = false;
var W = wrap.clientWidth;
if (!W) return;
var H = Math.round(Math.max(250, Math.min(420, W * 0.6)));
var dpr = Math.min(2, window.devicePixelRatio || 1);
canvas.style.height = H + "px";
if (!near) return;
canvas.width = Math.round(W * dpr);
canvas.height = Math.round(H * dpr);
ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
var cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
var F = reach * 7;
var scale = Math.min((W - 24) / (2.3 * reach), (H - 44) / (2 * reach * Math.sin(0.5) + TALL));
var midY = H / 2 + scale * TALL * cp * 0.38;
var depth = function (x, z) { return x * sy + z * cy; };
var proj = function (x, y, z) {
var back = depth(x, z);
var k = scale * F / (F - (y * sp + back * cp));
return [W / 2 + (x * cy - z * sy) * k, midY - (y * cp - back * sp) * k];
};
var facing = function (p) {
return (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[1][1] - p[0][1]) * (p[2][0] - p[0][0]) < 0;
};
drawn = bars.slice().sort(function (a, b) { return depth(a.x, a.z) - depth(b.x, b.z); }).map(function (b) {
var x0 = b.x - HALF, x1 = b.x + HALF, z0 = b.z - HALF, z1 = b.z + HALF, h = b.h;
var side = function (ax, az, bx, bz, colour) {
return { points: [proj(ax, 0, az), proj(bx, 0, bz), proj(bx, h, bz), proj(ax, h, az)], colour: colour };
};
var faces = [side(x0, z1, x1, z1, b.dark), side(x1, z1, x1, z0, b.light),
side(x1, z0, x0, z0, b.dark), side(x0, z0, x0, z1, b.light)].filter(function (f) { return facing(f.points); });
faces.push({ points: [proj(x0, h, z0), proj(x1, h, z0), proj(x1, h, z1), proj(x0, h, z1)], colour: b.top });
return { day: b, faces: faces };
});
ctx.clearRect(0, 0, W, H);
paintBlocks(ctx, drawn);
ctx.fillStyle = DIM;
ctx.font = '13px "IBM Plex Mono", ui-monospace, Menlo, monospace';
ctx.textAlign = "center";
ctx.textBaseline = "middle";
var edge = (cy >= 0 ? 1 : -1) * (rows / 2 + 0.35);
var last = null;
for (var m = 0; m < cols; m++) {
var at = proj(m - (cols - 1) / 2, 0, edge);
if (last && Math.hypot((at[0] - last[0]) / 30, (at[1] - last[1]) / 14) < 1) continue;
ctx.fillText(NAMES[from + m], at[0], at[1] + 8);
last = at;
}
}
function redraw() { if (!queued) { queued = true; requestAnimationFrame(render); } }
function turn(dx, dy) {
yaw += dx;
pitch = Math.max(0.2, Math.min(1.2, pitch + dy));
turned.forEach(function (fn) { fn(); });
redraw();
}
var grip = null;
canvas.addEventListener("pointerdown", function (e) {
grip = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 };
canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener("pointermove", function (e) {
if (!grip || e.pointerId !== grip.id) return;
var dx = e.clientX - grip.x, dy = e.clientY - grip.y;
grip.x = e.clientX;
grip.y = e.clientY;
grip.moved += Math.abs(dx) + Math.abs(dy);
if (grip.moved > 4) turn(dx * 0.01, e.pointerType === "touch" ? 0 : dy * 0.006);
});
canvas.addEventListener("pointerup", function (e) {
if (grip && grip.moved <= 4) {
var r = canvas.getBoundingClientRect();
var hit = blockAt(drawn, e.clientX - r.left, e.clientY - r.top);
if (hit) hint.textContent = hit.day.label;
}
grip = null;
});
canvas.addEventListener("pointercancel", function () { grip = null; });
canvas.addEventListener("keydown", function (e) {
var by = { ArrowLeft: [-0.15, 0], ArrowRight: [0.15, 0], ArrowUp: [0, -0.1], ArrowDown: [0, 0.1] }[e.key];
if (!by) return;
e.preventDefault();
turn(by[0], by[1]);
});
if (window.matchMedia("(pointer: coarse)").matches) hint.textContent = "Swipe to turn it. Tap a bar for its count.";
listen(window, "resize", redraw);
listen(window, "colorscheme", function () { pickColours(); render(); });
if (document.fonts) document.fonts.ready.then(redraw);
return {
canvas: canvas,
dayAt: function (x, y) { return grip && grip.moved > 4 ? null : blockAt(drawn, x, y); },
onTurn: function (fn) { turned.push(fn); },
show: function (on) { figure.classList.toggle("is-3d", on); if (on) render(); }
};
}
var projectFigure = $(".contrib.projects");
var bars = projectFigure && projectBars(projectFigure);
if (bars) mm.add(MOTION_OK, function () { bars.show(true); return function () { bars.show(false); }; });
var networkBox = $(".network");
if (networkBox) {
var noNetwork = function () { networkBox.classList.add("is-plain"); };
var drawNetwork = function () {
if (life.over) return;
var network = window.projectNetwork(networkBox);
if (!network) { noNetwork(); return; }
life.atEnd(network.stop);
network.show(true);
};
if (window.projectNetwork) drawNetwork();
else {
var networkScript = document.createElement("script");
networkScript.src = networkBox.dataset.src;
networkScript.onload = drawNetwork;
networkScript.onerror = noNetwork;
document.head.appendChild(networkScript);
}
}
function skyline(figure) {
var rects = $$("svg rect", figure);
var scroller = $(".contrib-scroll", figure);
if (!rects.length || !scroller) return null;
var canvas = document.createElement("canvas");
var ctx = canvas.getContext && canvas.getContext("2d");
if (!ctx) return null;
var PITCH = 13;
var xs = rects.map(function (r) { return Number(r.getAttribute("x")); });
var ys = rects.map(function (r) { return Number(r.getAttribute("y")); });
var minX = Math.min.apply(null, xs);
var minY = Math.min.apply(null, ys);
var days = rects.map(function (r, i) {
var title = $("title", r);
var count = title ? Number((title.textContent.match(/^(\d+)/) || [0, 0])[1]) : 0;
var level = Number(((r.getAttribute("class") || "").match(/contrib-l(\d)/) || [0, 0])[1]);
return {
col: Math.round((xs[i] - minX) / PITCH), row: Math.round((ys[i] - minY) / PITCH),
n: count, level: level, label: title ? title.textContent : ""
};
});
var cols = 1 + Math.max.apply(null, days.map(function (d) { return d.col; }));
var rows = 7;
var most = Math.max(1, Math.max.apply(null, days.map(function (d) { return d.n; })));
days.forEach(function (d) {
d.h = d.n ? 0.6 + 5.4 * Math.sqrt(d.n / most) : 0.12;
d.x = d.col - (cols - 1) / 2;
d.z = d.row - (rows - 1) / 2;
});
var TOPS, FRONT, SIDE, INK, DIM;
function pickColours() {
DIM = cssColour("--nv-dim");
TOPS = [0, 1, 2, 3, 4].map(function (level) { return cssColour("--day-" + level); });
FRONT = TOPS.map(function (c) { return darken(c, 0.62); });
SIDE = TOPS.map(function (c) { return darken(c, 0.8); });
INK = TOPS.map(function (c, level) { return level ? darken(c, 1.25) : cssColour("--nv-gutter"); });
}
pickColours();
var wrap = document.createElement("div");
wrap.className = "contrib-3d";
canvas.setAttribute("aria-hidden", "true");
wrap.appendChild(canvas);
scroller.parentNode.insertBefore(wrap, scroller.nextSibling);
var YAW = 0.04, PITCH_ANGLE = 1.05, F = 150, PAD = 8;
var cy = Math.cos(YAW), sy = Math.sin(YAW), cp = Math.cos(PITCH_ANGLE), sp = Math.sin(PITCH_ANGLE);
var a = 0.4;
function place(x, y, z) {
var xr = x * cy - z * sy, zr = x * sy + z * cy;
var yc = y * cp - zr * sp, dc = y * sp + zr * cp;
var k = F / (F - dc);
return [xr * k, -yc * k];
}
var box = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
days.forEach(function (d) {
[d.x - a, d.x + a].forEach(function (x) {
[d.z - a, d.z + a].forEach(function (z) {
[0, d.h].forEach(function (y) {
var pt = place(x, y, z);
box.x0 = Math.min(box.x0, pt[0]); box.x1 = Math.max(box.x1, pt[0]);
box.y0 = Math.min(box.y0, pt[1]); box.y1 = Math.max(box.y1, pt[1]);
});
});
});
});
var order = days.slice().sort(function (p, q) {
return ((p.x * sy + p.z * cy) * cp + p.h * 0.5 * sp) - ((q.x * sy + q.z * cy) * cp + q.h * 0.5 * sp);
});
var showing = false;
var near = false;
soon(wrap, function () { near = true; if (showing) render(); });
var drawn = [];
var MONO = '"IBM Plex Mono", ui-monospace, Menlo, monospace';
var SHADES = ["··", "░░", "▒▒", "▓▓", "██"];
var monthLabels = $$("svg text", figure).filter(function (t) { return /^[A-Z][a-z]{2}$/.test(t.textContent) && Number(t.getAttribute("y")) < 20; })
.map(function (t) { return { col: Math.round((Number(t.getAttribute("x")) - minX) / PITCH), text: t.textContent }; });
var dayLabels = [{ row: 1, text: "Mon" }, { row: 3, text: "Wed" }, { row: 5, text: "Fri" }];
var NOISE = "01<>/\\|{}[]=+*#%$&?!;:";
var asciiBoot = 1;
function renderAscii(W) {
var ctx = canvas.getContext("2d");
var dpr = Math.min(2, window.devicePixelRatio || 1);
ctx.font = "100px " + MONO;
var ratio = ctx.measureText("█").width / 100 || 0.6;
var perWeek = 2.5;
var MIN_CW = 5.6;
var cw = Math.min(11, (W - 16) / (4.5 + cols * perWeek));
if (cw < MIN_CW) {
cw = MIN_CW;
W = Math.ceil(16 + (4.5 + cols * perWeek) * cw);
}
canvas.style.width = W + "px";
var fs = cw / ratio;
var lineH = Math.round(fs * 1.15 * 10) / 10;
var top = Math.round(lineH * 1.6), left = 8 + cw * 4.5;
var H = Math.ceil(top + rows * lineH + 12);
canvas.style.height = H + "px";
if (!near) return;
canvas.width = Math.round(W * dpr);
canvas.height = Math.round(H * dpr);
ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
ctx.clearRect(0, 0, W, H);
ctx.font = fs + "px " + MONO;
ctx.textBaseline = "top";
ctx.fillStyle = DIM;
monthLabels.forEach(function (m) { ctx.fillText(m.text, left + m.col * perWeek * cw, 4); });
dayLabels.forEach(function (d) { ctx.fillText(d.text, 8, top + d.row * lineH); });
var tick = Math.floor(performance.now() / 50);
drawn = [];
days.forEach(function (d) {
var x = left + d.col * perWeek * cw, y = top + d.row * lineH;
var x1 = x + 2 * cw, y0 = y - lineH * 0.08, y1 = y + lineH * 0.92;
drawn.push({ day: d, faces: [{ points: [[x, y0], [x1, y0], [x1, y1], [x, y1]], colour: INK[d.level] }] });
var at = (d.col / cols) * 0.8 + ((d.row * 7 + d.col * 13) % 10) / 50;
if (asciiBoot < at) {
if ((d.col + d.row + tick) % 3 === 0) return;
ctx.fillStyle = asciiBoot > at - 0.06 ? TOPS[4] : TOPS[2];
ctx.fillText(NOISE[(d.col * 7 + d.row * 3 + tick) % NOISE.length], x, y);
return;
}
ctx.fillStyle = INK[d.level];
ctx.fillText(SHADES[d.level], x, y);
});
}
function render() {
var W = wrap.clientWidth;
if (!W) return;
var ascii = showing === "ascii";
canvas.classList.toggle("is-ascii", ascii);
if (ascii) { renderAscii(W); return; }
canvas.style.width = "";
var scale = (W - PAD * 2) / (box.x1 - box.x0);
var H = Math.max(120, Math.round((box.y1 - box.y0) * scale + PAD * 2));
canvas.style.height = H + "px";
if (!near) return;
var dpr = Math.min(2, window.devicePixelRatio || 1);
var ctx = canvas.getContext("2d");
canvas.width = Math.round(W * dpr);
canvas.height = Math.round(H * dpr);
ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
ctx.clearRect(0, 0, W, H);
var ox = PAD - box.x0 * scale;
var oy = (H - (box.y1 - box.y0) * scale) / 2 - box.y0 * scale;
var proj = function (x, y, z) {
var pt = place(x, y, z);
return [ox + pt[0] * scale, oy + pt[1] * scale];
};
drawn = order.map(function (d) {
var h = d.h;
var x0 = d.x - a, x1 = d.x + a, z0 = d.z - a, z1 = d.z + a;
return { day: d, faces: [
{ points: [proj(x0, 0, z1), proj(x1, 0, z1), proj(x1, h, z1), proj(x0, h, z1)], colour: FRONT[d.level] },
{ points: [proj(x1, 0, z1), proj(x1, 0, z0), proj(x1, h, z0), proj(x1, h, z1)], colour: SIDE[d.level] },
{ points: [proj(x0, h, z0), proj(x1, h, z0), proj(x1, h, z1), proj(x0, h, z1)], colour: TOPS[d.level] }
] };
});
paintBlocks(ctx, drawn);
}
var booting = null;
listen(window, "resize", function () {
if (showing) render();
});
listen(window, "colorscheme", function () {
pickColours();
if (showing) render();
});
return {
canvas: canvas,
dayAt: function (x, y) { return blockAt(drawn, x, y); },
show: function (on) {
var was = showing;
showing = on;
if (booting) { booting.kill(); booting = null; }
asciiBoot = 1;
if (on === "ascii" && was && was !== "ascii" && window.matchMedia(MOTION_OK).matches) {
var p = { b: 0 };
asciiBoot = 0;
booting = gsap.to(p, {
b: 1, duration: 0.9, ease: "power1.inOut",
onUpdate: function () { asciiBoot = p.b; render(); }
});
}
if (on) render();
}
};
}
if ("IntersectionObserver" in window) {
var restWatch = new IntersectionObserver(function (entries) {
entries.forEach(function (e) {
e.target.classList.toggle("is-offscreen", !e.isIntersecting);
});
});
$$(".github-panel .contrib, .chips").forEach(function (el) { restWatch.observe(el); });
life.atEnd(function () { restWatch.disconnect(); });
}
var decodeHeadings = !!window.Ascii && isIde && !isTerminal &&
window.matchMedia(MOTION_OK).matches && firstTime("headings");
mm.add(MOTION_OK, function () {
document.documentElement.classList.add("gsap-motion");
var activityCleanup = null;
var terminalCleanup = null;
if (isIde && !isTerminal) {
if (isHome && !introPlaying) startHero();
if (decodeHeadings) {
afterIntro(function () {
$$("main h1, main h2:not(.visually-hidden)").forEach(function (h) {
onFirstView(h, function () { window.Ascii.decode(h, 0.9); }, 24);
});
});
}
var graph = $(".github-panel .contrib:not(.overview):not(.activity):not(.projects) svg");
if (graph) {
var days, xs, minX, spanX;
onFirstView(graph, function () {
if (!days) return;
gsap.to(days, {
scale: 1,
duration: 0.7,
ease: "back.out(2)",
delay: function (i) { return ((xs[i] - minX) / spanX) * 3 + (i % 7) * 0.03; }
});
}, 60, function () {
if (yearFigure.classList.contains("is-3d")) return;
days = $$("rect", graph);
xs = days.map(function (d) { return parseFloat(d.getAttribute("x")) || 0; });
minX = Math.min.apply(null, xs);
spanX = Math.max.apply(null, xs) - minX || 1;
gsap.set(days, { scale: 0, transformOrigin: "50% 50%" });
});
}
var chips = $$(".chips li");
chips.forEach(function (chip) {
chip.addEventListener("pointerenter", function () {
gsap.fromTo(chip, { y: 0 }, {
y: -6, duration: 0.16, ease: "power2.out", yoyo: true, repeat: 1, overwrite: true
});
});
});
var activity = $(".contrib.activity svg");
if (activity) {
var sweep;
onFirstView(activity, function () { if (sweep) sweep.play(); }, 60, function () {
sweep = playActivity(activity);
if (sweep) activityCleanup = sweep.undo;
});
}
var overview = $(".contrib.overview svg");
if (overview) {
var arms = $$(".overview-arm", overview);
var shape = $(".overview-shape", overview);
var points = $$(".overview-dot", overview);
onFirstView(overview, function () {
gsap.timeline()
.to(arms, { scale: 1, duration: 0.6, ease: ARRIVE, stagger: 0.06 })
.to(shape, { scale: 1, duration: 0.7, ease: "back.out(1.6)" }, 0.3)
.to(points, { scale: 1, duration: 0.4, ease: "back.out(3)", stagger: 0.06 }, 0.6);
}, 60, function () {
gsap.set(arms, { scale: 0, svgOrigin: "180 125" });
if (shape) gsap.set(shape, { scale: 0, svgOrigin: "180 125" });
gsap.set(points, { scale: 0, transformOrigin: "50% 50%" });
});
}
}
if (playSession) {
var termWindow = $(".term-window");
if (introPlaying && termWindow) gsap.set(termWindow, { opacity: 0 });
afterIntro(function () {
gsap.fromTo(".term-window", { y: 40, scale: 0.92, opacity: 0, filter: "blur(8px)" }, {
y: 0, scale: 1, opacity: 1, filter: "blur(0px)",
duration: 0.6, ease: ARRIVE, transformOrigin: "50% 100%", clearProps: "filter"
});
terminalCleanup = playTerminal();
});
}
return function () {
document.documentElement.classList.remove("gsap-motion");
if (activityCleanup) activityCleanup();
if (terminalCleanup) terminalCleanup();
};
});
mm.add(MOTION_OK + " and " + MOUSE, function () {
$$(".button").forEach(function (button) {
var toX = gsap.quickTo(button, "x", { duration: 0.16, ease: "power2.out" });
var toY = gsap.quickTo(button, "y", { duration: 0.16, ease: "power2.out" });
button.addEventListener("pointermove", function (e) {
var r = button.getBoundingClientRect();
var restX = r.left + r.width / 2 - gsap.getProperty(button, "x");
var restY = r.top + r.height / 2 - gsap.getProperty(button, "y");
toX((e.clientX - restX) * 0.12);
toY((e.clientY - restY) * 0.2 - 2);
});
button.addEventListener("pointerleave", function () {
toX(0);
toY(0);
gsap.to(button, { scale: 1, duration: 0.15, ease: "power2.out" });
});
button.addEventListener("pointerdown", function () {
gsap.to(button, { scale: 0.95, duration: 0.08, ease: "power2.out" });
});
button.addEventListener("pointerup", function () {
gsap.to(button, { scale: 1, duration: 0.2, ease: "back.out(3)" });
});
});
var lights = $$(".card, .strength, .github-panel .contrib, .qa").map(function (panel) {
var box = document.createElement("span");
box.className = "hover-light";
box.setAttribute("aria-hidden", "true");
var light = document.createElement("i");
box.appendChild(light);
panel.appendChild(box);
var move = function (e) {
var r = box.getBoundingClientRect();
light.style.transform = "translate(" + (e.clientX - r.left) + "px," + (e.clientY - r.top) + "px)";
};
panel.addEventListener("pointerenter", move);
panel.addEventListener("pointermove", move);
return box;
});
return function () {
lights.forEach(function (box) { box.remove(); });
};
});
$$(".card-links a").forEach(function (a) {
var words = a.lastChild;
if (!words || words.nodeType !== 3 || !/→\s*$/.test(words.nodeValue)) return;
words.nodeValue = words.nodeValue.replace(/\s*→\s*$/, "");
var arrow = document.createElement("span");
arrow.className = "link-go";
arrow.textContent = "\u00a0→";
a.appendChild(arrow);
});
listen(document, "touchstart", function () {}, { passive: true });
mm.add(MOUSE, function () {
var panel = $(".github-panel");
if (!panel) return;
var moves = window.matchMedia(MOTION_OK).matches;
var SVG = "http://www.w3.org/2000/svg";
var tip = document.createElement("div");
tip.className = "graph-tip";
tip.setAttribute("aria-hidden", "true");
var tipText = document.createElement("span");
tip.appendChild(tipText);
document.body.appendChild(tip);
function showTip(text, r) {
tipText.textContent = text;
var w = tip.offsetWidth, h = tip.offsetHeight;
var x = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2));
var y = r.top - h - 10;
if (y < 40) y = r.bottom + 10;
tip.style.transform = "translate(" + Math.round(x) + "px," + Math.round(y) + "px)";
tip.classList.add("is-on");
}
var on = null, undo = null, leaving = 0;
function clear() {
clearTimeout(leaving);
leaving = 0;
if (undo) undo();
on = undo = null;
tip.classList.remove("is-on");
}
function leave() {
if (on && !leaving) leaving = setTimeout(clear, 70);
}
function pick(key, text, r, lift) {
clearTimeout(leaving);
leaving = 0;
if (on === key) return;
if (undo) undo();
on = key;
undo = lift();
showTip(text, r);
}
function overMark(e) {
var mark = e.target;
var title = mark.querySelector && mark.querySelector("title");
if (mark === on) { pick(mark); return; }
if (!title || !/^(rect|circle)$/.test(mark.tagName)) { leave(); return; }
pick(mark, title.textContent, mark.getBoundingClientRect(), function () {
title.remove();
var copy = mark.cloneNode(false);
copy.classList.add("cell-lift");
mark.ownerSVGElement.appendChild(copy);
if (moves) {
gsap.fromTo(copy, { scale: 1, transformOrigin: "50% 50%" },
{ scale: mark.tagName === "rect" ? 1.6 : 2, duration: 0.14, ease: "power2.out" });
}
return function () {
gsap.killTweensOf(copy);
copy.remove();
mark.appendChild(title);
};
});
}
function overPicture(e) {
var picture = e.currentTarget === (bars && bars.canvas) ? bars : sky;
var r = picture.canvas.getBoundingClientRect();
var hit = picture.dayAt(e.clientX - r.left, e.clientY - r.top);
if (!hit) { leave(); return; }
var xs = [], ys = [];
hit.faces.forEach(function (f) { f.points.forEach(function (pt) { xs.push(pt[0]); ys.push(pt[1]); }); });
var left = r.left + Math.min.apply(null, xs), right = r.left + Math.max.apply(null, xs);
var top = r.top + Math.min.apply(null, ys), bottom = r.top + Math.max.apply(null, ys);
pick(hit.day, hit.day.label, { left: left, top: top, bottom: bottom, width: right - left }, function () {
var svg = document.createElementNS(SVG, "svg");
svg.setAttribute("class", "day-lift");
svg.setAttribute("aria-hidden", "true");
svg.style.width = r.width + "px";
svg.style.height = r.height + "px";
hit.faces.forEach(function (f) {
var shape = document.createElementNS(SVG, "polygon");
shape.setAttribute("points", f.points.join(" "));
shape.setAttribute("fill", f.colour);
svg.appendChild(shape);
});
picture.canvas.parentNode.appendChild(svg);
if (moves) gsap.fromTo(svg, { y: 0 }, { y: -4, duration: 0.14, ease: "power2.out" });
return function () { gsap.killTweensOf(svg); svg.remove(); };
});
}
var svgs = $$(".contrib-scroll svg, .overview svg", panel);
svgs.forEach(function (svg) {
svg.addEventListener("pointerover", overMark);
svg.addEventListener("pointerleave", leave);
});
var pictures = [sky, bars].filter(Boolean);
pictures.forEach(function (p) {
p.canvas.addEventListener("pointermove", overPicture);
p.canvas.addEventListener("pointerleave", leave);
});
if (bars) bars.onTurn(clear);
window.addEventListener("scroll", clear, { passive: true });
return function () {
clear();
svgs.forEach(function (svg) {
svg.removeEventListener("pointerover", overMark);
svg.removeEventListener("pointerleave", leave);
});
pictures.forEach(function (p) {
p.canvas.removeEventListener("pointermove", overPicture);
p.canvas.removeEventListener("pointerleave", leave);
});
window.removeEventListener("scroll", clear);
tip.remove();
};
});
var CPP = [
"#include <iostream>",
"",
"// one squrl, one day",
"bool eat()   { return true;  }",
"bool sleep() { return true;  }",
"bool dead()  { return false; }",
"",
"int main() {",
"    if (eat() && sleep() && !dead()) {",
"        std::cout << \"coffee && code\\n\";",
"    } else {",
"        std::cout << \"brb, rebooting\\n\";",
"    }",
"",
"    // where the good coffee is",
"    std::cout << \"there's no place like 127.0.0.1\\n\";",
"    return 0;",
"}"
];
var CODE_SPEED = 3;
function cppTokens(line) {
var out = [];
var re = /(\/\/.*$)|(#\w+)|(<\w+>)|("(?:\\.|[^"\\])*")|([A-Za-z_]\w*)|(\d+)|(\s+)|(.)/g;
var m;
while ((m = re.exec(line))) {
var cls = m[1] ? "c" : m[2] ? "p" : (m[3] || m[4]) ? "s" : m[6] ? "n" : "";
if (m[5]) {
if (/^(bool|int|if|else|return|true|false)$/.test(m[5])) cls = "k";
else if (m[5] === "std" || m[5] === "cout") cls = "t";
else if (line.charAt(re.lastIndex) === "(") cls = "f";
}
out.push({ cls: cls, text: m[0], indent: !!m[7] && m.index === 0 });
}
return out;
}
function playTerminal() {
var box = $(".term-screen");
var shellBox = $("#term .term-out");
if (!box || !shellBox) return null;
var fallback = box.innerHTML;
var fileRows = box.querySelectorAll("li").length || 18;
var shellFallback = shellBox ? shellBox.innerHTML : "";
var STOP = {};
var alive = true;
var stopConfetti = null;
var sr = document.createElement("div");
sr.className = "term-sr";
sr.innerHTML = fallback + shellFallback;
box.parentNode.insertBefore(sr, box);
box.textContent = "";
var screen = document.createElement("div");
screen.setAttribute("aria-hidden", "true");
box.appendChild(screen);
shellBox.textContent = "";
var shell = document.createElement("div");
shell.setAttribute("aria-hidden", "true");
shellBox.appendChild(shell);
var llMode = $(".ll-mode");
var llFile = $(".ll-file");
var llCmd = $(".ll-cmd");
var llPos = $(".ll-pos");
var fileFallback = llFile ? llFile.textContent : "";
var posFallback = llPos ? llPos.textContent : "";
function statusMode(name) {
if (!llMode) return;
llMode.textContent = name;
llMode.setAttribute("data-mode", name);
}
function statusCmd(text) { if (llCmd) llCmd.textContent = text; }
function statusPos(line, col) { if (llPos) llPos.textContent = "All  " + line + ":" + col; }
function cursorOn(el) { if (window.__ideCursor) window.__ideCursor(el); }
var termButton = $('.ll-sheet[data-sheet="term"]');
function termSheet(open) {
if (!termButton || !termButton.offsetParent) return;
if ((termButton.getAttribute("aria-expanded") === "true") !== open) termButton.click();
}
function scrollShell() { shellBox.scrollTop = shellBox.scrollHeight; }
function wait(ms) {
return new Promise(function (resolve, reject) {
setTimeout(function () { if (alive) resolve(); else reject(STOP); }, ms);
});
}
function make(tag, cls, text, parent) {
var node = document.createElement(tag);
if (cls) node.className = cls;
if (text != null) node.textContent = text;
if (parent) parent.appendChild(node);
return node;
}
var cursor = null;
function prompt() {
var line = make("p", null, null, shell);
make("span", "ps1", null, line);
var typed = make("span", null, "", line);
cursor = make("span", "term-cursor", null, line);
scrollShell();
return typed;
}
async function run(cmd) {
var typed = prompt();
await wait(600);
cursor.classList.add("is-held");
for (var i = 0; i < cmd.length; i++) {
typed.textContent += cmd[i];
await wait(40 + Math.random() * 60);
}
cursor.classList.remove("is-held");
await wait(380);
cursor.remove();
}
function say(text, cls) { make("p", cls, text, shell); scrollShell(); }
async function nvim(file, lines) {
screen.textContent = "";
var nv = make("div", "nv", null, screen);
var buf = make("ol", "nv-buf", null, nv);
var caret = make("span", "nv-caret");
var row = null;
function setMode(name) {
nv.setAttribute("data-mode", name.toLowerCase());
statusMode(name);
}
function openLine() {
row = make("li", "nv-row", null, buf);
row.appendChild(caret);
cursorOn(row);
}
setMode("NORMAL");
statusCmd('"' + file + '" [New]');
openLine();
statusPos(1, 1);
await wait(1100);
setMode("INSERT");
statusCmd("");
await wait(450);
var bytes = 0;
for (var i = 0; i < lines.length; i++) {
if (i > 0) { openLine(); statusPos(i + 1, 1); await wait((90 + Math.random() * 90) / CODE_SPEED); }
var col = 0;
var pieces = cppTokens(lines[i]);
for (var p = 0; p < pieces.length; p++) {
var piece = pieces[p];
var span = make("span", piece.cls ? "sx-" + piece.cls : null, "", row);
row.appendChild(caret);
if (piece.indent) {
span.textContent = piece.text;
col += piece.text.length;
continue;
}
for (var c = 0; c < piece.text.length; c++) {
var ch = piece.text[c];
span.textContent += ch;
col++;
statusPos(i + 1, col + 1);
if (llFile) llFile.textContent = file + " [+]";
await wait(((/[;{}]/.test(ch) ? 90 : 0) + 16 + Math.random() * 34) / CODE_SPEED);
}
}
bytes += lines[i].length + 1;
}
await wait(700);
setMode("NORMAL");
await wait(800);
setMode("COMMAND");
statusCmd(":");
await wait(320);
for (var k = 0; k < 2; k++) {
statusCmd(":" + "wq".slice(0, k + 1));
await wait(170);
}
await wait(420);
setMode("NORMAL");
if (llFile) llFile.textContent = file;
statusCmd('"' + file + '" ' + lines.length + "L, " + bytes + "B written");
await wait(800);
}
async function boot() {
var GLYPHS = "01<>/\\|{}[]=+*#%$&?!;:";
screen.textContent = "";
var pre = make("pre", "term-boot", null, screen);
var COLS = 80, ROWS = fileRows, FRAMES = 24;
var settle = [];
for (var r = 0; r < ROWS; r++) settle.push(r / ROWS * 0.7 + Math.random() * 0.25);
for (var f = 0; f <= FRAMES; f++) {
var p = f / FRAMES;
var lines = [];
for (var y = 0; y < ROWS; y++) {
var line = "";
for (var x = 0; x < COLS; x++) {
line += p >= settle[y] || Math.random() < 0.35 ? " " : GLYPHS[(Math.random() * GLYPHS.length) | 0];
}
lines.push(line);
}
pre.textContent = lines.join("\n");
await wait(40);
}
screen.textContent = "";
}
(async function () {
try {
await boot();
shell.textContent = "";
statusMode("TERMINAL");
termSheet(true);
await wait(250);
await run("nvim codingsqurl.cpp");
await wait(350);
termSheet(false);
await nvim("codingsqurl.cpp", CPP);
statusMode("TERMINAL");
termSheet(true);
await run("g++ -std=c++17 -o codingsqurl codingsqurl.cpp");
statusCmd("");
await wait(900);
await run("./codingsqurl");
await wait(250);
say("coffee && code", "t-ok");
await wait(600);
say("there's no place like 127.0.0.1", "t-punchline");
stopConfetti = confetti();
await wait(500);
prompt();
} catch (e) {
if (e !== STOP) throw e;
}
})();
return function () {
alive = false;
if (stopConfetti) stopConfetti();
box.innerHTML = fallback;
shellBox.innerHTML = shellFallback;
if (sr.parentNode) sr.parentNode.removeChild(sr);
statusMode("NORMAL");
statusCmd("");
if (llFile) llFile.textContent = fileFallback;
if (llPos) llPos.textContent = posFallback;
cursorOn(null);
};
}
function confetti() {
var canvas = document.createElement("canvas");
canvas.setAttribute("aria-hidden", "true");
canvas.style.cssText = "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:9999";
document.body.appendChild(canvas);
var ctx = canvas.getContext("2d");
var dpr = Math.min(window.devicePixelRatio || 1, 2);
var W = 0;
var H = 0;
function size() {
W = window.innerWidth;
H = window.innerHeight;
canvas.width = W * dpr;
canvas.height = H * dpr;
ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
size();
window.addEventListener("resize", size);
var COLORS;
function pickColours() {
COLORS = ["--c-green", "--c-gold", "--c-red", "--c-green", "--c-gold", "--c-red", "--c-ink"].map(cssColour);
}
pickColours();
window.addEventListener("colorscheme", pickColours);
var pieces = [];
function fire(x, y, count, angle, spread, speed) {
for (var i = 0; i < count; i++) {
var a = (angle + (Math.random() - 0.5) * spread) * Math.PI / 180;
var v = speed * (0.25 + Math.random() * 0.9);
pieces.push({
x: x, y: y,
vx: Math.cos(a) * v, vy: Math.sin(a) * v,
w: 6 + Math.random() * 6, h: 4 + Math.random() * 6,
round: Math.random() < 0.25,
color: (Math.random() * COLORS.length) | 0,
spin: Math.random() * Math.PI * 2, spinV: (Math.random() - 0.5) * 0.3,
flip: Math.random() * Math.PI * 2, flipV: 0.08 + Math.random() * 0.12,
sway: Math.random() * Math.PI * 2, swayV: 0.03 + Math.random() * 0.04,
fall: 1.4 + Math.random() * 1.6,
life: 0
});
}
}
var volleys = [setTimeout(function () {
fire(0, H + 10, 220, -64, 34, 36);
fire(W, H + 10, 220, -116, 34, 36);
}, 0)];
var raf = 0;
var last = performance.now();
function frame(now) {
var dt = Math.min((now - last) / 16.67, 3);
last = now;
ctx.clearRect(0, 0, W, H);
for (var i = pieces.length - 1; i >= 0; i--) {
var p = pieces[i];
p.life += dt;
p.vy += 0.12 * dt;
p.vx *= Math.pow(0.985, dt);
if (p.vy > p.fall) p.vy += (p.fall - p.vy) * 0.08 * dt;
p.sway += p.swayV * dt;
p.x += (p.vx + Math.sin(p.sway) * 1.4) * dt;
p.y += p.vy * dt;
p.spin += p.spinV * dt;
p.flip += p.flipV * dt;
if (p.y > H + 40 || p.life > 1500) { pieces.splice(i, 1); continue; }
ctx.save();
ctx.translate(p.x, p.y);
ctx.rotate(p.spin);
ctx.scale(1, Math.cos(p.flip));
ctx.globalAlpha = Math.min(1, (1500 - p.life) / 60);
ctx.fillStyle = COLORS[p.color];
if (p.round) {
ctx.beginPath();
ctx.arc(0, 0, p.h / 2, 0, Math.PI * 2);
ctx.fill();
} else {
ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
}
ctx.restore();
}
if (pieces.length || now - start < 2000) raf = requestAnimationFrame(frame);
else stop();
}
var start = performance.now();
raf = requestAnimationFrame(frame);
function stop() {
cancelAnimationFrame(raf);
volleys.forEach(clearTimeout);
window.removeEventListener("resize", size);
window.removeEventListener("colorscheme", pickColours);
if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
}
return stop;
}
function playActivity(svg) {
var NS = "http://www.w3.org/2000/svg";
var line = $(".activity-line", svg);
var area = $(".activity-area", svg);
var dots = $$(".activity-dot", svg);
if (!line || !dots.length) return null;
var pts = dots.map(function (dot) {
var title = dot.querySelector("title");
return {
x: parseFloat(dot.getAttribute("cx")),
y: parseFloat(dot.getAttribute("cy")),
n: parseInt((title && title.textContent) || "", 10) || 0
};
});
var base = Math.max.apply(null, pts.map(function (p) { return p.y; }));
var x0 = pts[0].x;
var x1 = pts[pts.length - 1].x;
var lineD = line.getAttribute("d");
var areaD = area && area.getAttribute("d");
var made = [];
var tweens = [];
function el(tag, attrs, parent) {
var node = document.createElementNS(NS, tag);
Object.keys(attrs).forEach(function (k) { node.setAttribute(k, attrs[k]); });
(parent || svg).appendChild(node);
made.push(node);
return node;
}
var ys = pts.map(function () { return base; });
function redraw() {
var d = pts.map(function (p, i) { return (i ? "L" : "M") + p.x + " " + ys[i]; }).join(" ");
line.setAttribute("d", d);
if (area) area.setAttribute("d", d + " L" + x1 + " " + base + " L" + x0 + " " + base + " Z");
dots.forEach(function (dot, i) { dot.setAttribute("cy", ys[i]); });
}
function yAt(x) {
for (var i = 1; i < pts.length; i++) {
if (x <= pts[i].x) {
var t = (x - pts[i - 1].x) / (pts[i].x - pts[i - 1].x);
return ys[i - 1] + (ys[i] - ys[i - 1]) * t;
}
}
return ys[ys.length - 1];
}
var id = "activity-reveal-" + Math.random().toString(36).slice(2, 8);
var defs = el("defs", {});
var clip = el("clipPath", { id: id }, defs);
var reveal = el("rect", { x: 0, y: 0, width: x0, height: 200 }, clip);
var lit = "var(--day-4)";
var grad = el("linearGradient", { id: id + "-scan", x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
el("stop", { offset: "0", "stop-color": lit, "stop-opacity": "0" }, grad);
el("stop", { offset: "1", "stop-color": lit, "stop-opacity": "0.35" }, grad);
line.setAttribute("clip-path", "url(#" + id + ")");
if (area) {
area.setAttribute("clip-path", "url(#" + id + ")");
gsap.set(area, { opacity: 0.35 });
}
dots.forEach(function (dot) { dot.setAttribute("r", 0); });
redraw();
var beam = el("rect", { x: x0 - 1, y: 10, width: 2, height: base - 10, fill: "url(#" + id + "-scan)" });
var halo = el("circle", { cx: x0, cy: base, r: 11, fill: lit, "fill-opacity": 0.18 });
var head = el("circle", { cx: x0, cy: base, r: 4.5, fill: "var(--c-ink)" });
[beam, halo, head].forEach(function (n) { n.style.pointerEvents = "none"; });
gsap.set([beam, halo, head], { opacity: 0 });
function burst(p) {
var ring = el("circle", { cx: p.x, cy: p.y, r: 3, fill: "none", stroke: lit, "stroke-width": 2 });
var label = el("text", {
x: p.x, y: p.y - 12, "text-anchor": "middle", class: "activity-burst"
});
label.textContent = "+" + p.n;
ring.style.pointerEvents = label.style.pointerEvents = "none";
var tl = gsap.timeline({ onComplete: function () { ring.remove(); label.remove(); } });
tl.fromTo(ring, { attr: { r: 3 }, opacity: 0.9 },
{ attr: { r: 14 + p.n * 3 }, opacity: 0, duration: 0.9, ease: "power2.out" }, 0)
.fromTo(label, { opacity: 0, attr: { y: p.y - 6 } },
{ opacity: 1, attr: { y: p.y - 18 }, duration: 0.35, ease: "back.out(2)" }, 0.05)
.to(label, { opacity: 0, attr: { y: p.y - 30 }, duration: 0.6, ease: "power1.in" }, 0.9);
tweens.push(tl);
}
var sweep = 3;
var at = function (p) { return ((p.x - x0) / (x1 - x0 || 1)) * sweep; };
var scan = { x: x0 };
var tl = gsap.timeline({ paused: true, onUpdate: redraw });
tweens.push(tl);
tl.to([beam, halo, head], { opacity: 1, duration: 0.25 }, 0)
.to(scan, {
x: x1, duration: sweep, ease: "none",
onUpdate: function () {
var y = yAt(scan.x);
reveal.setAttribute("width", scan.x + 4);
beam.setAttribute("x", scan.x - 1);
halo.setAttribute("cx", scan.x); halo.setAttribute("cy", y);
head.setAttribute("cx", scan.x); head.setAttribute("cy", y);
}
}, 0);
pts.forEach(function (p, i) {
var t = at(p);
var dot = dots[i];
if (p.n > 0) {
var proxy = { y: base };
tl.to(proxy, {
y: p.y, duration: 1.1, ease: "elastic.out(1, 0.45)",
onUpdate: function () { ys[i] = proxy.y; }
}, t)
.to(dot, { attr: { r: 5 }, duration: 0.3, ease: "back.out(3)" }, t + 0.05)
.to(dot, { attr: { r: 3 }, duration: 0.5, ease: "power2.out" }, t + 0.4)
.add(function () { burst(p); }, t + 0.08)
.fromTo(halo, { attr: { r: 11 } }, { attr: { r: 18 }, duration: 0.15, yoyo: true, repeat: 1 }, t);
} else {
tl.to(dot, { attr: { r: 3 }, duration: 0.35, ease: "back.out(3)" }, t);
}
});
tl.to([beam, halo, head], { opacity: 0, duration: 0.4, ease: "power1.out" }, sweep + 0.05);
if (area) tl.to(area, { opacity: 1, duration: 1, ease: "power2.out" }, sweep);
var last = pts[pts.length - 1];
var pulse = el("circle", { cx: last.x, cy: last.y, r: 3, fill: "none", stroke: lit, "stroke-width": 1.5 });
pulse.style.pointerEvents = "none";
gsap.set(pulse, { opacity: 0 });
tl.add(function () {
tweens.push(gsap.fromTo(pulse, { attr: { r: 3 }, opacity: 0.8 },
{ attr: { r: 13 }, opacity: 0, duration: 1.8, ease: "power2.out", repeat: -1, repeatDelay: 0.4 }));
}, sweep + 1.2);
tl.add(function () {
line.removeAttribute("clip-path");
if (area) area.removeAttribute("clip-path");
});
return { play: function () { tl.play(); }, undo: function () {
tweens.forEach(function (t) { t.kill(); });
made.forEach(function (n) { if (n.parentNode) n.parentNode.removeChild(n); });
line.setAttribute("d", lineD);
line.removeAttribute("clip-path");
if (area) { area.setAttribute("d", areaD); area.removeAttribute("clip-path"); gsap.set(area, { clearProps: "opacity" }); }
dots.forEach(function (dot, i) { dot.setAttribute("r", 3); dot.setAttribute("cy", pts[i].y); });
} };
}
var ide = isIde ? (function () {
var editor = $("#editor");
var gutter = $(".gutter", editor);
var agent = $("#agent");
var log = $(".agent-log", agent);
var termOut = $("#term .term-out");
var mode = $(".ll-mode");
var posEl = $(".ll-pos");
var reduce = window.matchMedia(LESS_MOTION).matches;
var LINE = 24;
var SECTIONS = [
{ id: "top" },
{ id: "about", run: "about" },
{ id: "strengths", run: "strengths" },
{ id: "work", run: "latest" },
{ id: "activity" },
{ id: "contact" }
].filter(function (s) { return $("#" + s.id); });
var text = function (el) { return el ? el.textContent.replace(/\s+/g, " ").trim() : ""; };
var texts = function (sel, doc) { return $$(sel, doc).map(text); };
var wait = function (ms) {
return new Promise(function (r) { setTimeout(function () { if (!life.over) r(); }, reduce ? 0 : ms); });
};
var projects = function (doc) { return texts("#work .card h3", doc); };
var COMMANDS = {
strengths: function (doc) { return ["grep '^##' README.md", texts(".strength h3", doc).map(function (t) { return "## " + t; })]; },
latest: function (doc) { return ["ls ~/projects/latest", [{ text: projects(doc).join("  "), cls: "out-blue" }]]; },
about: function (doc) { return ["whatis coding_squrl", ["coding_squrl (1) - " + text($("#about .qa dd", doc))]]; }
};
var TOPICS = {
work: { page: "work", at: "#work" },
strengths: { page: "home", at: "#strengths" },
tools: { page: "activity", at: ".chips" },
activity: { page: "activity", at: "#activity" },
contact: { page: here === "work" ? "work" : "contact", at: "#contact" },
about: { page: "home", at: "#about" }
};
var LOCAL = [];
if (isTerminal) {
COMMANDS = {};
TOPICS = {};
LOCAL = [
["again", /\b(again|replay|rerun|restart)\b/, "Running it again from the top."],
["setup", /\b(set ?up|n?vim|neovim|zsh|shell|editor|compiler?|g\+\+|terminal)\b/,
"zsh, nvim and g++ (C++17), on 127.0.0.1. Everything in the editor and the terminal is typed out live, one key at a time."],
["program", /\b(program|cpp|codingsqurl\.cpp|this code|what does (it|this)( code)? do|eat|sleep|dead|main)\b/,
"codingsqurl.cpp is " + CPP.length + " lines of C++: eat(), sleep() and dead(), and a main() that prints \"coffee && code\" when the first two are true and the last isn't. Then it says there's no place like 127.0.0.1."]
];
}
var busy = 0;
function setMode(name) {
if (!mode) return;
mode.textContent = name;
mode.setAttribute("data-mode", name);
}
function work(name) { busy++; setMode(name); }
function done() { busy = Math.max(0, busy - 1); if (!busy) setMode("NORMAL"); }
var queue = Promise.resolve();
var ran = {};
function ps1() { var s = document.createElement("span"); s.className = "ps1"; return s; }
function run(key) {
if (!termOut || ran[key] || !COMMANDS[key]) return;
ran[key] = true;
queue = queue.then(function () {
var spec = COMMANDS[key](document);
var idle = $(".term-idle", termOut);
var line = document.createElement("p");
var cmd = document.createElement("span");
line.appendChild(ps1());
line.appendChild(cmd);
termOut.insertBefore(line, idle);
work("TERMINAL");
var typed = Promise.resolve();
if (reduce) cmd.textContent = spec[0];
else {
cmd.classList.add("is-typing");
spec[0].split("").forEach(function (ch) {
typed = typed.then(function () { cmd.textContent += ch; termOut.scrollTop = termOut.scrollHeight; return wait(32); });
});
}
return typed.then(function () { return wait(250); }).then(function () {
cmd.classList.remove("is-typing");
spec[1].forEach(function (o) {
var p = document.createElement("p");
p.className = "out" + (o.cls ? " " + o.cls : "");
p.textContent = o.text !== undefined ? o.text : o;
termOut.insertBefore(p, idle);
});
while (termOut.children.length > 60) termOut.removeChild(termOut.firstChild);
termOut.scrollTop = termOut.scrollHeight;
done();
return wait(300);
});
});
}
function add(cls, html) {
var el = document.createElement("div");
el.className = cls;
if (html !== undefined) el.innerHTML = html;
log.appendChild(el);
log.scrollTop = log.scrollHeight;
return el;
}
function stream(el, html) {
if (reduce) { el.innerHTML = html; return Promise.resolve(); }
var holder = document.createElement("div");
holder.innerHTML = html;
var plain = holder.textContent;
var words = plain.split(/(\s+)/);
var p = Promise.resolve();
var shown = "";
words.forEach(function (w) {
p = p.then(function () { shown += w; el.textContent = shown; log.scrollTop = log.scrollHeight; return wait(/\s/.test(w) ? 0 : 28); });
});
return p.then(function () { el.innerHTML = html; log.scrollTop = log.scrollHeight; });
}
function think() {
var el = add("msg-think", "");
if (reduce) return { stop: function () { el.remove(); } };
var frames = "⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏";
var i = 0;
var timer = setInterval(function () { el.textContent = frames[i++ % frames.length] + " thinking"; }, 80);
life.atEnd(function () { clearInterval(timer); });
return { stop: function () { clearInterval(timer); el.remove(); } };
}
function jump(topic) {
var t = TOPICS[topic];
if (!t || t.page !== here) return;
add("msg-tool", "<b>Jump</b> " + PAGES[here].file);
closeSheets();
var target = $(t.at);
if (target) target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
run(topic);
}
var facts = null;
function readFacts() {
if (facts) return facts;
var names = Object.keys(PAGES).filter(function (n) { return n !== "resume"; });
facts = Promise.all(names.map(function (n) { return readPage(n).catch(function () { return null; }); })).then(function (docs) {
if (docs.indexOf(null) >= 0) facts = null;
var pages = {};
names.forEach(function (n, i) { if (docs[i]) pages[n] = docs[i]; });
return window.Brain.read(pages);
});
return facts;
}
function findAnswer(question) {
return readFacts().then(function (f) {
var r = window.Brain.answer(question, f);
var mine = r.kind !== "refuse" && LOCAL.filter(function (l) { return l[1].test(question.toLowerCase()); })[0];
return mine ? { kind: "answer", topic: mine[0], parts: [mine[2]] } : r;
});
}
function speak(parts) {
var el = add("msg-agent");
var p = Promise.resolve();
parts.forEach(function (part) {
var into = el;
if (typeof part !== "string") {
if (!/^(https:\/\/|mailto:|\.\/(#[a-z]+)?$|[a-z]+$)/.test(part.href)) { part = part.text; }
else {
into = document.createElement("a");
into.href = part.href;
part = part.text;
var link = into;
p = p.then(function () { el.appendChild(link); });
}
}
(reduce ? [part] : part.split(/(\s+)/)).forEach(function (w) {
p = p.then(function () {
into.appendChild(document.createTextNode(w));
log.scrollTop = log.scrollHeight;
return !w || /^\s/.test(w) ? null : wait(28);
});
});
});
return p.then(function () { el.normalize(); });
}
function give(r) {
var t = r.kind === "answer" && TOPICS[r.topic];
if (t && t.page === here) {
jump(r.topic);
return wait(350).then(function () { return speak(r.parts); });
}
if (!t) return speak(r.parts);
var page = PAGES[t.page];
add("msg-tool", "<b>Read</b> " + page.file);
return speak(r.parts.concat(" ", { text: "Open " + page.file, href: page.href + (t.page === "home" ? t.at : "") }));
}
var talking = Promise.resolve();
function ask(question) {
talking = talking.then(function () {
work("AGENT");
add("msg-user").textContent = question;
var t = think();
return Promise.all([findAnswer(question), wait(450)]).then(function (got) {
var r = got[0];
if (ENDPOINT && r.open) {
return askModel(question).then(function (parts) { t.stop(); return speak(parts); }, function () { t.stop(); return give(r); });
}
t.stop();
return give(r).then(function () {
if (r.topic === "again") setTimeout(function () { location.hash = "run"; location.reload(); }, reduce ? 0 : 700);
});
}).catch(function () {
t.stop();
return speak(["Something went wrong there. Try again, or email ", { text: "squrl@codingsqurl.com", href: "mailto:squrl@codingsqurl.com" }, "."]);
}).then(done);
});
}
var endpointTag = $('meta[name="agent-endpoint"]');
var ENDPOINT = endpointTag ? endpointTag.getAttribute("content") : "";
var turns = [];
function askModel(question) {
var controller = window.AbortController ? new AbortController() : null;
var timer = setTimeout(function () { if (controller) controller.abort(); }, 15000);
return fetch(ENDPOINT, {
method: "POST",
headers: { "Content-Type": "application/json" },
body: JSON.stringify({ question: question, history: turns }),
signal: controller ? controller.signal : undefined
}).then(function (res) {
if (!res.ok) throw new Error("agent " + res.status);
return res.json();
}).then(function (data) {
var answer = String(data.answer || "").trim();
if (!answer) throw new Error("empty");
turns.push({ q: question, a: answer });
if (turns.length > 3) turns.shift();
return [answer];
}).finally(function () { clearTimeout(timer); });
}
if (window.Brain) $$(".agent-asks a", agent).forEach(function (a) {
a.addEventListener("click", function (e) {
e.preventDefault();
ask(a.textContent);
});
});
var form = $(".agent-input", agent);
if (form && window.Brain) {
form.hidden = false;
var note = $(".agent-note", agent);
if (note && ENDPOINT) note.hidden = false;
var input = $("input", form);
var phoneWidth = window.matchMedia("(max-width: 899.98px)");
var terminalLink = $(".ll-terminal");
if (terminalLink && phoneWidth.matches) input.placeholder = "ask, or type :terminal";
form.addEventListener("submit", function (e) {
e.preventDefault();
var q = input.value.trim().slice(0, window.Brain.MAX);
if (!q) return;
input.value = "";
if (terminalLink && /^:?\s*term(inal)?$/i.test(q)) {
window.location.href = terminalLink.href;
return;
}
var scheme = q.match(/^:?\s*colou?rscheme\s+(rasta|quiet)$/i);
if (scheme && window.setColorscheme) {
window.setColorscheme(scheme[1].toLowerCase());
return;
}
ask(q);
});
}
var sheetButtons = $$(".ll-sheet");
function closeSheets() {
sheetButtons.forEach(function (b) {
b.setAttribute("aria-expanded", "false");
var pane = document.getElementById(b.getAttribute("aria-controls"));
if (pane) pane.classList.remove("is-open");
});
}
sheetButtons.forEach(function (b) {
b.addEventListener("click", function () {
var open = b.getAttribute("aria-expanded") !== "true";
closeSheets();
if (!open) return;
b.setAttribute("aria-expanded", "true");
var pane = document.getElementById(b.getAttribute("aria-controls"));
if (pane) {
pane.classList.add("is-open");
if (pane === agent) { log.scrollTop = log.scrollHeight; }
else if (termOut) termOut.scrollTop = termOut.scrollHeight;
}
});
});
$$(".sheet-close").forEach(function (b) {
b.hidden = false;
listen(b, "click", closeSheets);
});
$$(".ll-link").forEach(function (a) { a.addEventListener("click", closeSheets); });
listen(document, "keydown", function (e) {
if (e.key === "Escape") closeSheets();
});
life.atEnd(closeSheets);
var thumb = document.createElement("div");
thumb.className = "scrollthumb";
thumb.setAttribute("aria-hidden", "true");
thumb.style.top = "0";
document.body.appendChild(thumb);
life.atEnd(function () { thumb.remove(); });
document.documentElement.classList.add("has-gutter");
var cursorEl = $(".cursorline", editor);
if (cursorEl) cursorEl.style.top = "0";
var lastSection = null;
var at = null;
var shown = {};
var strip = null, middle = null, stripLines = 0;
function numberLines(lines) {
if (!gutter || lines === stripLines) return;
stripLines = lines;
var up = document.createElement("div"), down = document.createElement("div"), all = [];
for (var i = 1; i <= lines; i++) all.push(i);
up.textContent = all.join("\n");
down.textContent = all.reverse().join("\n");
middle = document.createElement("b");
strip = document.createElement("div");
strip.className = "numbers";
strip.append(down, middle, up);
gutter.replaceChildren(strip);
shown.line = shown.strip = null;
}
var code = isTerminal ? $(".term-screen", editor) : null;
var cursorTarget = null;
function snapCode() {
if (!code) return;
code.style.paddingTop = "";
var off = code.getBoundingClientRect().top - editor.getBoundingClientRect().top;
var gap = (LINE - (off % LINE)) % LINE;
if (gap > 0.5) code.style.paddingTop = gap + "px";
}
function cursorRow() {
var el = cursorTarget || (code && code.querySelector("li:last-child"));
if (!el) return 0;
return Math.max(0, Math.round((el.getBoundingClientRect().top - editor.getBoundingClientRect().top) / LINE));
}
if (isTerminal) {
window.__ideCursor = function (el) { cursorTarget = el; refresh(); };
}
function measure() {
var y = window.scrollY, win = window.innerHeight;
var tab = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--tab-h")) || 34;
var term = $("#term"), ll = $(".lualine");
var bottom = ll ? ll.offsetHeight : 0;
if (term && window.innerWidth >= 900) {
var look = getComputedStyle(term);
if (look.position === "fixed" && look.display !== "none") bottom += term.offsetHeight;
}
snapCode();
var all = document.documentElement.scrollHeight;
var area = win - tab - bottom;
at = {
top: editor.getBoundingClientRect().top + y,
lines: Math.ceil(editor.offsetHeight / LINE),
cursor: tab + win * 0.33,
row: isTerminal ? cursorRow() : 0,
max: all - win,
tab: tab,
area: area,
thumb: Math.max(24, area * win / all),
sections: SECTIONS.map(function (s) { return $("#" + s.id).getBoundingClientRect().top + y; })
};
numberLines(at.lines);
}
function slide(el, name, y) {
if (!el || shown[name] === y) return;
shown[name] = y;
el.style.transform = "translateY(" + y + "px)";
}
function place() {
var y = window.scrollY;
var cur = isTerminal ? Math.min(at.lines, at.row + 1)
: Math.max(1, Math.min(at.lines, Math.floor((y + at.cursor - at.top) / LINE) + 1));
slide(cursorEl, "band", (isTerminal ? 0 : at.top - y) + (cur - 1) * LINE);
slide(strip, "strip", (cur - 1 - stripLines) * LINE);
if (middle && shown.line !== cur) { shown.line = cur; middle.textContent = cur; }
var section = SECTIONS[0];
SECTIONS.forEach(function (s, i) { if (at.sections[i] - y <= at.cursor) section = s; });
if (section && section !== lastSection) {
lastSection = section;
if (heroStarted || !isHome || !window.matchMedia(MOTION_OK).matches) run(section.run);
}
var pos = (y <= 2 ? "Top" : y >= at.max - 2 ? "Bot" : Math.round(y / at.max * 100) + "%") + "  " + cur + ":1";
if (posEl && !isTerminal && shown.pos !== pos) posEl.textContent = shown.pos = pos;
if (shown.thumb !== at.thumb) { shown.thumb = at.thumb; thumb.style.height = at.thumb + "px"; }
slide(thumb, "bar", at.tab + (at.max > 0 ? y / at.max : 0) * (at.area - at.thumb));
return y;
}
function refresh() { measure(); place(); }
listen(window, "scroll", function () {
if (place() >= at.max - 1) playTheRest();
}, { passive: true });
listen(window, "resize", refresh);
var settled = function () { refresh(); if (at.max <= 1) playTheRest(); };
if (document.readyState === "complete") requestAnimationFrame(settled);
else listen(window, "load", settled);
if (document.fonts) document.fonts.ready.then(refresh);
if ("ResizeObserver" in window) {
var sizes = new ResizeObserver(refresh);
sizes.observe(editor);
sizes.observe(document.body);
life.atEnd(function () { sizes.disconnect(); });
}
refresh();
var introDone = false;
function intro() {
if (introDone || reduce) return;
if (!isTerminal && !firstTime("agent")) return;
introDone = true;
var still = $$(".agent-log > *", agent).map(function (el) { return { cls: el.className, html: el.innerHTML, text: el.textContent }; });
log.innerHTML = "";
talking = talking.then(function () {
work("AGENT");
var p = wait(500);
still.forEach(function (m) {
p = p.then(function () {
if (m.cls === "msg-user") { add(m.cls).textContent = m.text; return wait(500); }
if (m.cls === "msg-tool") { add(m.cls, m.html); return wait(300); }
var t = think();
return wait(700).then(function () { t.stop(); return stream(add(m.cls), m.html); }).then(function () { return wait(250); });
});
});
return p.then(done);
});
}
return { intro: intro };
})() : null;
if (ideIntroWanted) ideIntro();
function ideIntro() {
if (ide) ide.intro();
else ideIntroWanted = true;
}
life.atEnd(function () { mm.revert(); });
}
(function () {
function newLife() {
var listening = new AbortController();
var endings = [];
return {
over: false,
listen: function (target, type, fn, options) {
target.addEventListener(type, fn, Object.assign({ signal: listening.signal }, options));
},
atEnd: function (fn) { endings.push(fn); },
end: function () {
this.over = true;
listening.abort();
endings.forEach(function (fn) { fn(); });
}
};
}
var FRESH = 5 * 60 * 1000;
var kept = {};
function read(address) {
var url = new URL(address, location.href);
var key = url.origin + url.pathname;
if (kept[key] && Date.now() - kept[key].at < FRESH) return kept[key].page;
var page = fetch(key).then(function (res) {
if (!res.ok) throw new Error(key + ": " + res.status);
return res.text();
}).then(function (html) { return new DOMParser().parseFromString(html, "text/html"); });
var mine = kept[key] = { at: Date.now(), page: page };
page.catch(function () { if (kept[key] === mine) delete kept[key]; });
return page;
}
var life = null;
window.Page = {
read: read,
start: function () { life = newLife(); startPage(life); },
stop: function () { life.end(); }
};
window.Page.start();
})();
