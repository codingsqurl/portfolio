// Animations, made with GSAP (gsap.min.js, served from this site).
//
// The rules this file follows:
// - Everything is visible without it. If this script fails, the page still works and
//   looks right; it just doesn't move.
// - Hardly any text moves. The motion is on the UI: buttons, panels, the graph, the nav.
// - People who've asked their device for less motion get no sliding or bouncing.
// - Pointer effects (buttons leaning toward the cursor, the light on the panels) only
//   run on computers with a mouse, since phones have no cursor to follow.

// startPage sets up the page that's open. Clicking a tab swaps in another page without a full
// load (tabs.js), and then this runs again for the new one. So whatever outlives the page's own
// elements has to stop with it: "life" is for that (see the end of this file).
function startPage(life) {
  // Listens like addEventListener, until the page is swapped. For the window, the document and
  // the parts that stay when a tab is swapped: what's inside the page goes with the page.
  var listen = life.listen;

  // The site used to be one long page, so links to its sections are still out there. These
  // go to the page that section is on now. (About and strengths are still on the home page.)
  var MOVED = { "#work": "work", "#activity": "activity", "#contact": "contact" };
  if (document.body.getAttribute("data-page") === "home" && MOVED[location.hash]) {
    location.replace(MOVED[location.hash]);
    return;
  }

  if (!window.gsap) return;

  var gsap = window.gsap;

  // A confident arrival: fast at first, then settles gently.
  var ARRIVE = "expo.out";
  var MOTION_OK = "(prefers-reduced-motion: no-preference)";
  var LESS_MOTION = "(prefers-reduced-motion: reduce)";
  var MOUSE = "(hover: hover) and (pointer: fine)";

  var $ = function (selector, scope) { return (scope || document).querySelector(selector); };
  var $$ = function (selector, scope) {
    return Array.prototype.slice.call((scope || document).querySelectorAll(selector));
  };

  // Where the editor's visible area ends, in pixels from the top of the window: the line
  // between the editor and the term:// pane on computers, the top of the statusline on
  // phones (and the window's bottom on pages with neither). Scroll animations start when
  // something crosses this line, because below it, on computers, is the terminal pane:
  // anything starting there would play hidden behind it.
  function editorBottom() {
    // The email bar sits on top of the terminal (computers) or the statusline (phones).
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

  // Runs fn once, the first time el comes into view above that line: when its top has
  // risen lift pixels past it (or straight away if it's already there when the page
  // loads). The browser does the watching, so nothing is measured while the page scrolls.
  //
  // prepare is optional: it's run earlier, for things that take a while to set up (see soon).
  var SOON = 600; // pixels below the line
  var waiting = []; // the ones that haven't been seen yet
  var line = null;  // editorBottom(), kept until the window changes size
  function onFirstView(el, fn, lift, prepare) {
    if (!el || !("IntersectionObserver" in window)) return;
    lift = lift == null ? 40 : lift;
    if (prepare) soon(el, prepare);
    watch(el, fn, lift);
  }
  // Runs fn once, before el is seen: whenever the browser next has nothing better to do, or,
  // if it's never idle, just before el is scrolled to. So a page full of graphs never sets
  // them all up in one go.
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
        // The area it watches ends at the line, and goes far above the window, so something
        // already scrolled past counts as seen too.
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
  // At the bottom of the page nothing can rise any further, so whatever's left plays.
  function playTheRest() { waiting.slice().forEach(function (one) { one.run(); }); }

  // The heading scramble, the home agent typing its opening and the terminal's show play in
  // full once per visit; after that the page is simply finished. A visit is this browser tab
  // until it's closed (session storage, nothing longer). True the first time it's asked about
  // a name. If the browser won't let us remember, it's never the first time, so nobody sits
  // through the same thing on every page. (theme.js reads "played-terminal" too.)
  function firstTime(name) {
    try {
      if (sessionStorage.getItem("played-" + name)) return false;
      sessionStorage.setItem("played-" + name, "1");
      return true;
    } catch (e) { return false; }
  }

  // A colour from the palette at the top of style.css, like cssColour("--day-4").
  function cssColour(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  var mm = gsap.matchMedia();
  var isHome = !!$(".hero");
  var isTerminal = document.body.classList.contains("term-page");
  var isIde = document.body.classList.contains("ide");

  // The pages, and the file name each one goes by in the tabs. "here" is the open one.
  var PAGES = {
    home: { href: "./", file: "README.md" },
    work: { href: "work", file: "work.md" },
    activity: { href: "activity", file: "activity.md" },
    resume: { href: "resume", file: "resume.md" },
    contact: { href: "contact", file: "contact.md" }
  };
  var here = document.body.getAttribute("data-page");

  // Gets a page of this site to read things from: the open one straight away, another by
  // fetching it (Page.read, below). The hero's cube and the agent use this, so what they show
  // always comes from the real page.
  function readPage(name) {
    return name === here ? Promise.resolve(document) : window.Page.read(PAGES[name].href);
  }

  // On the terminal page the open buffer, :terminal, is the last tab; on a phone the tab
  // bar scrolls, so start it scrolled to the end, where that tab is.
  if (isTerminal) {
    var termTabs = $(".tabline .nav-links");
    if (termTabs) termTabs.scrollLeft = termTabs.scrollWidth;
  }

  // The page has arrived: straight away, or when the ASCII intro uncovers it. The headline
  // and buttons don't wait for this. They're plain HTML that shows with the first paint, so
  // nothing here may hide them, not even for a moment.
  var heroStarted = false;
  var ideIntroWanted = false;
  function startHero() {
    if (heroStarted) return;
    heroStarted = true;
    ideIntro();
  }

  // ===== First: the ASCII intro =====
  // The terminal page opens on the squirrel at its desk, drawn in live ASCII (ascii.js).
  // It resolves out of noise, then types; each burst of typing turns one layer of the
  // scrambled Rubik's cube on its monitor. Solved, the cube turns its green side to you,
  // the squirrel sits back, and the camera dives into the monitor until the green fills
  // the screen. A scan line then clears the green away, and the screen it dove into is
  // the terminal window, which then plays its session.
  //
  // - The full show plays the first time in a visit. After that the page opens on the
  //   finished session (theme.js takes the cover away before the page is first painted). "Run it again" plays the session whenever it's asked for.
  // - People who've asked for less motion get one still frame of the squirrel and the
  //   solved cube, which fades away by itself.
  // - Scrolling or a key press hurries it along; a click, Tab or Escape hurries it most.
  // - It's skipped for any address with a # (like "Run it again", terminal#run), or if
  //   anything it needs is missing.
  // (The quick "flash" mode below is kept for a page that wants a short version.)
  var intro = $(".ascii-intro");
  var introPlaying = false;
  // Things that should wait until the intro has gone, so nothing plays unseen under it.
  var afterIntroQueue = [];
  function afterIntro(fn) {
    if (introPlaying) afterIntroQueue.push(fn);
    else fn();
  }
  var playSession = false;
  if (isTerminal) {
    var again = location.hash === "#run";
    playSession = firstTime("terminal") || again;
    // It was asked for once, so a reload doesn't run it yet again.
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
    // A quiet hint in the corner that it can be skipped (it fades in after a moment).
    if (mode !== "still") {
      var hint = document.createElement("p");
      hint.className = "ascii-intro-hint";
      hint.textContent = window.matchMedia("(pointer: coarse)").matches ? "tap to skip" : "esc / click to skip";
      intro.appendChild(hint);
    }
    root.classList.add("ascii-intro-live", "ascii-intro-lock");
    // A reload starts at the top too, instead of jumping back down the page.
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    window.scrollTo({ top: 0, behavior: "instant" });

    var phone = window.matchMedia("(max-width: 640px)").matches;
    // Small (7px) characters, so there are enough of them for the squirrel's detail (about
    // 200 across the picture on a laptop). A computer that can't draw that many quickly gets
    // bigger ones, and so fewer (see keepUp), rather than a page that's stuck until it's over.
    var SIZES = [7, 9, 12, 16];
    var size = 0;
    var grid = A.Grid(canvas, function (W) { return SIZES[size]; }, phone ? 1.5 : 2);
    grid.bloom = 0.6; // a soft CRT glow round the characters
    var FIT = phone ? 1 : 0.94; // how much of the screen's short side the picture fills
    // Where the camera starts: a little in, on the head and the monitor (the desk's
    // bottom edge is cut). Phones are tall and narrow, so they frame the monitor and the head.
    var START = phone ? { x: 0.41, y: 0.4, z: 1.45 } : { x: 0.45, y: 0.37, z: 1.25 };
    var cube = A.Cube();
    var sq = null;
    var done = false;
    var master = null;
    var pace = 1;
    var st = { boot: 0, face: 0, zoom: 0, lean: 0, wipe: 0, wiping: false };

    // The timings, in seconds.
    var BOOT = 0.9;        // resolving out of the noise
    var TYPE_AT = 0.7;     // the first keystroke
    var MOVES = 10;        // quarter turns in the scramble, so also in the solve
    var MOVES_AT = 1.35;   // the first turn
    var TURN = 0.18, GAP = 0.06;
    var SOLVED = MOVES_AT + MOVES * (TURN + GAP);
    var FACE = 0.6;        // turning the green side to you
    var HOLD = 0.45;       // a beat to admire it
    var ZOOM = 1.5;        // the dive into the monitor
    var WIPE = 0.6;        // the scan line clearing the green
    var ZOOM_AT = SOLVED + FACE + HOLD;

    // When each key is pressed: quick runs with the odd pause, until it's solved. Even
    // ones are the left paw, odd ones the right.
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

    // Keeps the page responsive while the intro draws. The time from a frame we drew to the
    // next one is what it really cost, painting included. If that's too long, the picture gets
    // simpler: bigger characters, no glow, and no extra-sharp pixels. It takes two slow frames
    // in a row, so a single hiccup (the picture loading, say) doesn't count.
    var SLOW = 40; // milliseconds: well over a normal frame, even on a phone saving its battery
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

    // About 30 frames a second: smooth for ASCII, and half the work of every frame. On a slow
    // device the next frame waits twice as long as the last one took, so most of the time is
    // free for the rest of the page (a tap on "skip", for one).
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

      // A gentle wobble while it's being solved, settling square to you at the end.
      var wob = mode === "still" ? 0 : 1 - st.face;
      cube.rx = (-26 + Math.sin(now * 1.3) * 5 * wob) * (1 - st.face);
      cube.ry = (-36 + Math.sin(now * 0.9) * 7 * wob) * (1 - st.face);

      // The camera starts framed on the squirrel's head and the monitor, then dives
      // until the cube's green centre fills the screen. The zoom multiplies by the same
      // amount each moment, while the cube glides steadily to the middle of the screen.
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

    // The wipe: the intro's black goes and only the not-yet-cleared part is painted.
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

      // The squirrel resolves, the cube is solved one layer per burst of typing...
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
      // ...then it turns the green side to you and the squirrel sits back...
      master.to(st, { face: 1, duration: FACE, ease: "power2.inOut" }, SOLVED)
        .to(st, { lean: 1, duration: 0.45, ease: "back.out(2)" }, SOLVED + 0.05)
        // ...and the camera dives into the monitor. The zoom grows by the same factor
        // each moment, so it feels like flying forward at a steady speed.
        .to(st, { zoom: 1, duration: ZOOM, ease: "sine.inOut" }, ZOOM_AT);
      wipeTo(master, ZOOM_AT + ZOOM);
    }

    var moves = mode === "still" ? [] : cube.scramble(MOVES, Math.random);

    if (mode === "still") {
      // One frame, no motion: it rests, then fades away by itself.
      st.boot = 1;
      A.loadSquirrel().then(function (s) { sq = s; }, function () { /* the cube alone */ })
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
        // Noise plays while the picture loads. If it can't be read (or takes too long),
        // the quick flash plays instead.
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

    // Scrolling or a key press hurries it along: it speeds up smoothly rather than
    // jumping. A click, Tab or Escape hurries it most.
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
        hurry(6); // Tab isn't stopped, so it still lands on "Skip to content"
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

    // All done: the intro goes and the page scrolls normally again.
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
  // ===== Everyone: the tool chips' light wave waits until you see it =====
  // The wave is a CSS loop (style.css, "Skill chips"). It's held back until the chips are
  // a third of the way on screen, then starts from the first chip.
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

  // ===== Everyone: the info bar's clock and counter =====
  // A live clock (the visitor's own time) and this year's contribution count, padded with
  // zeros like an odometer. The count is read from the graph's caption, so it's always
  // the same number the graph shows.
  var clock = $(".nav-clock");
  if (clock) {
    var pad = function (n) { return String(n).padStart(2, "0"); };
    var showTime = function () {
      var d = new Date();
      clock.textContent = pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds());
    };
    showTime();
    var ticking = setInterval(showTime, 1000);
    // Nobody can see it in a tab that's in the background.
    life.atEnd(function () { clearInterval(ticking); });
    listen(document, "visibilitychange", function () {
      clearInterval(ticking);
      if (document.hidden) return;
      showTime();
      ticking = setInterval(showTime, 1000);
    });
  }

  // ===== Everyone: view toggles ("Projects: List Grid", "Graph: 3D 2D") =====
  // Each remembers its choice in this browser (if it can; it's only a convenience).
  function remembered(key, fallback) {
    try { return localStorage.getItem(key) || fallback; } catch (e) { return fallback; }
  }
  function remember(key, value) {
    try { localStorage.setItem(key, value); } catch (e) { /* private window: fine */ }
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
    box.hidden = false; // style.css was already keeping its space, so nothing moves
    choose(remembered("view-" + name, fallback), false);
  }

  var projectGrid = $("#work .card-grid");
  if (projectGrid) {
    viewToggle("projects", function (view) { projectGrid.classList.toggle("is-list", view === "list"); }, "list");
  }

  var YEAR = ".github-panel .contrib:not(.overview):not(.activity):not(.projects)";
  var yearFigure = $(YEAR);

  // ===== Everyone: the GitHub cube behind the hero =====
  // A faint ASCII cube, turning slowly, whose faces are this year's contribution squares
  // (ascii.js, heroCube). The days are read from the graph on the activity page, so it always
  // matches. It's decoration, so screen readers skip it; less motion gets it standing still.
  // Its canvas is in the page from the start, so the headline doesn't move when it's drawn.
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

  // ===== Blocks, for both 3D graphs =====
  // A block is { day: what it stands for (with a "label"), faces: [{ points, colour }] }.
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
  // The block drawn at a point. They're painted back to front, so the last one is nearest.
  function blockAt(blocks, x, y) {
    for (var i = blocks.length - 1; i >= 0; i--) {
      if (blocks[i].faces.some(function (f) { return inside(x, y, f.points); })) return blocks[i];
    }
    return null;
  }

  // ===== Commits by project, as 3D bars =====
  // Months run one way and projects the other; a bar is as tall as that month's commits. The
  // numbers come from the flat graph the server drew. Drag it (or use the arrow keys) to turn
  // it. It only redraws when it's turned, so it costs nothing while it sits there.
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
    var reach = Math.hypot(cols / 2, rows / 2) + 0.4; // how far the corners get as it turns
    var drawn = [], queued = false, turned = [];
    var near = false; // until it's drawn (see soon), it only takes up its space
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
      // Sized for the widest and tallest it can be at any angle, so it doesn't grow and shrink.
      var scale = Math.min((W - 24) / (2.3 * reach), (H - 44) / (2 * reach * Math.sin(0.5) + TALL));
      var midY = H / 2 + scale * TALL * cp * 0.38;
      var depth = function (x, z) { return x * sy + z * cy; };
      var proj = function (x, y, z) {
        var back = depth(x, z);
        var k = scale * F / (F - (y * sp + back * cp));
        return [W / 2 + (x * cy - z * sy) * k, midY - (y * cp - back * sp) * k];
      };
      // A side faces you if its corners run clockwise on screen.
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

      // The months, along whichever long edge is nearest.
      ctx.fillStyle = DIM;
      ctx.font = '13px "IBM Plex Mono", ui-monospace, Menlo, monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      var edge = (cy >= 0 ? 1 : -1) * (rows / 2 + 0.35);
      var last = null;
      for (var m = 0; m < cols; m++) {
        var at = proj(m - (cols - 1) / 2, 0, edge);
        // Seen from the end they bunch up, so skip any that would overlap.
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
      // A tap, not a drag: say what's under the finger (a mouse gets the tooltip).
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
  // Less motion gets the flat graph.
  if (bars) mm.add(MOTION_OK, function () { bars.show(true); return function () { bars.show(false); }; });

  // ===== My projects as a network =====
  // The top of the activity page (network.js). It's the only page that has it, so it's the
  // only one that fetches the script. If the script can't be fetched, the space kept for the
  // drawing closes up and its list of links is still there.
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
    if (window.projectNetwork) drawNetwork(); // it's here from an earlier look at this page
    else {
      var networkScript = document.createElement("script");
      networkScript.src = networkBox.dataset.src;
      networkScript.onload = drawNetwork;
      networkScript.onerror = noNetwork;
      document.head.appendChild(networkScript);
    }
  }

  // ===== The contribution graph as a 3D skyline =====
  // Every day of the year is a block, as tall as that day was busy (the counts come from
  // the squares' own tooltips), in GitHub's greens. It's drawn on a canvas with a little
  // perspective, far blocks first so near ones cover them. It's one still picture: the
  // whole year from the front, stretched across the box, with nothing to drag or spin.
  function skyline(figure) {
    var rects = $$("svg rect", figure);
    var scroller = $(".contrib-scroll", figure);
    if (!rects.length || !scroller) return null;
    var canvas = document.createElement("canvas");
    var ctx = canvas.getContext && canvas.getContext("2d");
    if (!ctx) return null;

    var PITCH = 13; // the 2D squares are 10px with a 3px gap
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
      d.h = d.n ? 0.6 + 5.4 * Math.sqrt(d.n / most) : 0.12; // a thin tile for quiet days
      d.x = d.col - (cols - 1) / 2;
      d.z = d.row - (rows - 1) / 2; // the top row (Sunday) is at the back
    });

    // The flat graph's own colours (style.css, --day-); the sides are the same in shade.
    // INK is for the ASCII view: characters are thin, so they're a little brighter.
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

    // One fixed view: the year runs left to right, seen from the front and above, turned
    // just enough that the blocks' right sides show. Looking down this steeply, the tall
    // blocks don't hide the ones behind them.
    var YAW = 0.04, PITCH_ANGLE = 1.05, F = 150, PAD = 8;
    var cy = Math.cos(YAW), sy = Math.sin(YAW), cp = Math.cos(PITCH_ANGLE), sp = Math.sin(PITCH_ANGLE);
    var a = 0.4; // half a block, so there's a gap between them

    // Where a point lands at scale 1, centred on 0,0. Every other size is just this times
    // the scale, so the drawing can be fitted to the box exactly.
    function place(x, y, z) {
      var xr = x * cy - z * sy, zr = x * sy + z * cy;
      var yc = y * cp - zr * sp, dc = y * sp + zr * cp;
      var k = F / (F - dc);
      return [xr * k, -yc * k];
    }

    // The outline of every block, so the fit includes the tallest ones.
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

    // Far blocks first, so near ones cover them.
    var order = days.slice().sort(function (p, q) {
      return ((p.x * sy + p.z * cy) * cp + p.h * 0.5 * sp) - ((q.x * sy + q.z * cy) * cp + q.h * 0.5 * sp);
    });

    var showing = false; // false, "3d" or "ascii"
    var near = false;    // until it's drawn (see soon), it only takes up its space
    soon(wrap, function () { near = true; if (showing) render(); });

    // Where each day was last drawn, back to front, so the one under the cursor can be found.
    var drawn = [];

    // ----- The ASCII view -----
    // The year printed like terminal output: each day is a two-character block shaded by
    // how busy it was ("··" for none, then "░░ ▒▒ ▓▓ ██"), in the same colours, with the
    // month names along the top and Mon/Wed/Fri down the side (read from the 2D graph's
    // own labels). It's drawn straight from the days, so it's sharp at any size.
    var MONO = '"IBM Plex Mono", ui-monospace, Menlo, monospace';
    var SHADES = ["··", "░░", "▒▒", "▓▓", "██"];
    var monthLabels = $$("svg text", figure).filter(function (t) { return /^[A-Z][a-z]{2}$/.test(t.textContent) && Number(t.getAttribute("y")) < 20; })
      .map(function (t) { return { col: Math.round((Number(t.getAttribute("x")) - minX) / PITCH), text: t.textContent }; });
    var dayLabels = [{ row: 1, text: "Mon" }, { row: 3, text: "Wed" }, { row: 5, text: "Fri" }];
    var NOISE = "01<>/\\|{}[]=+*#%$&?!;:";
    var asciiBoot = 1; // 0..1: how far the days have decoded in, left to right

    function renderAscii(W) {
      var ctx = canvas.getContext("2d");
      var dpr = Math.min(2, window.devicePixelRatio || 1);
      // Size the font so the whole year fits the box: 4 characters of day labels, then
      // two characters and half a space for each week.
      ctx.font = "100px " + MONO;
      var ratio = ctx.measureText("█").width / 100 || 0.6;
      var perWeek = 2.5;
      // Never smaller than readable: on a phone the year is wider than the screen, so
      // it scrolls sideways, like the 2D graph does.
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
        // While decoding, each day shows a flickering code glyph until its column's turn.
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

    // Stretch the year across the full width of the box, then make the canvas exactly as
    // tall as that needs, so there's no empty band above or below it.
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
      // The day drawn at a point on the canvas (the nearest one, where blocks overlap).
      dayAt: function (x, y) { return blockAt(drawn, x, y); },
      show: function (on) {
        var was = showing;
        showing = on;
        if (booting) { booting.kill(); booting = null; }
        asciiBoot = 1;
        // Switching to ASCII, the days decode in from the left (with full motion).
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

  // ===== Everyone: the looping lights rest while they're off screen =====
  // The graph squares twinkle and the tool chips' light wave runs on a loop (style.css,
  // "Lights"). There are dozens of them, so they pause while you can't see them, which
  // saves phone batteries, and pick up where they left off when you scroll back.
  if ("IntersectionObserver" in window) {
    var restWatch = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        e.target.classList.toggle("is-offscreen", !e.isIntersecting);
      });
    });
    $$(".github-panel .contrib, .chips").forEach(function (el) { restWatch.observe(el); });
    life.atEnd(function () { restWatch.disconnect(); });
  }

  // ===== Full motion =====

  var decodeHeadings = !!window.Ascii && isIde && !isTerminal &&
    window.matchMedia(MOTION_OK).matches && firstTime("headings");

  mm.add(MOTION_OK, function () {
    document.documentElement.classList.add("gsap-motion");
    var activityCleanup = null;
    var terminalCleanup = null;

    if (isIde && !isTerminal) {
      // The home page starts at once. With the ASCII intro, this waits until the scan line
      // uncovers the page.
      if (isHome && !introPlaying) startHero();

      // Each heading decodes from scrambled code glyphs the first time it comes
      // into view, an echo of the intro (ascii.js, decode). The letters keep their places.
      // Only on the first page of a visit: on the others the headings are just there.
      if (decodeHeadings) {
        afterIntro(function () {
          $$("main h1, main h2:not(.visually-hidden)").forEach(function (h) {
            onFirstView(h, function () { window.Ascii.decode(h, 0.9); }, 24);
          });
        });
      }

      // Cards, strengths, chips and About answers no longer fade in on scroll: they sit
      // ready when you get to them (taste-skill pass). The visuals below still play.

      // The year replays: the contribution squares fill in week by week, January first.
      // Only their size animates, so the CSS twinkle (which uses opacity) carries on.
      var graph = $(".github-panel .contrib:not(.overview):not(.activity):not(.projects) svg");
      if (graph) {
        var days, xs, minX, spanX;
        onFirstView(graph, function () {
          if (!days) return;
          gsap.to(days, {
            scale: 1,
            // About 3 seconds from January to today, so the sweep is easy to follow.
            duration: 0.7,
            ease: "back.out(2)",
            delay: function (i) { return ((xs[i] - minX) / spanX) * 3 + (i % 7) * 0.03; }
          });
        }, 60, function () {
          // The 3D and ASCII views cover the squares, so there'd be nothing to see.
          if (yearFigure.classList.contains("is-3d")) return;
          days = $$("rect", graph);
          xs = days.map(function (d) { return parseFloat(d.getAttribute("x")) || 0; });
          minX = Math.min.apply(null, xs);
          spanX = Math.max.apply(null, xs) - minX || 1;
          gsap.set(days, { scale: 0, transformOrigin: "50% 50%" });
        });
      }

      // Tool chips hop when you point at one.
      var chips = $$(".chips li");
      chips.forEach(function (chip) {
        chip.addEventListener("pointerenter", function () {
          gsap.fromTo(chip, { y: 0 }, {
            y: -6, duration: 0.16, ease: "power2.out", yoyo: true, repeat: 1, overwrite: true
          });
        });
      });

      // The 31-day activity graph plays like a heartbeat monitor. A glowing scanner sweeps
      // left to right over about 3 seconds (matching the contribution graph) and draws the
      // line flat behind it. Each busy day springs up as the scanner reaches it, with a
      // ripple and a "+N" that floats off. When the sweep ends, the shading fills in and
      // today's dot keeps a slow pulse.
      var activity = $(".contrib.activity svg");
      if (activity) {
        var sweep;
        onFirstView(activity, function () { if (sweep) sweep.play(); }, 60, function () {
          sweep = playActivity(activity);
          if (sweep) activityCleanup = sweep.undo;
        });
      }

      // Activity overview: the cross grows out from the middle, then the shape and its
      // dots spring out to their values.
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
      // Once the ASCII intro has cleared (straight away if there isn't one), the code area
      // rises into focus and the session plays. Until then it waits, hidden, so it doesn't
      // start unseen.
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

  // ===== Mouse only: things that react to the cursor =====

  mm.add(MOTION_OK + " and " + MOUSE, function () {
    // Buttons lean a little toward the cursor, and squish when pressed.
    $$(".button").forEach(function (button) {
      var toX = gsap.quickTo(button, "x", { duration: 0.16, ease: "power2.out" });
      var toY = gsap.quickTo(button, "y", { duration: 0.16, ease: "power2.out" });

      button.addEventListener("pointermove", function (e) {
        // Measured from where the button rests, not from where it has leaned to.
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

    // A soft light follows the cursor across the cards and the dark panels. It's a patch of
    // light that slides (a transform), trimmed to the panel; style.css fades it in and out.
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

  // The arrow in "View code →" gets its own <span>, so it can step forward on its own.
  $$(".card-links a").forEach(function (a) {
    var words = a.lastChild;
    if (!words || words.nodeType !== 3 || !/→\s*$/.test(words.nodeValue)) return;
    words.nodeValue = words.nodeValue.replace(/\s*→\s*$/, "");
    var arrow = document.createElement("span");
    arrow.className = "link-go";
    arrow.textContent = "\u00a0→"; // a space that phones' flex layout can't drop
    a.appendChild(arrow);
  });

  // iPhones only show a pressed state (:active, in style.css) if the page listens for touches.
  listen(document, "touchstart", function () {}, { passive: true });

  // The graphs: point at a day and it stands out, with a tooltip that's there at once. Less
  // motion gets the same, without the movement.
  mm.add(MOUSE, function () {
    var panel = $(".github-panel");
    if (!panel) return;
    var moves = window.matchMedia(MOTION_OK).matches;
    var SVG = "http://www.w3.org/2000/svg";

    var tip = document.createElement("div");
    tip.className = "graph-tip";
    tip.setAttribute("aria-hidden", "true"); // the graphs describe themselves already
    var tipText = document.createElement("span");
    tip.appendChild(tipText);
    document.body.appendChild(tip);

    // Above the day (r, its box on screen), or below it if there's no room.
    function showTip(text, r) {
      tipText.textContent = text;
      var w = tip.offsetWidth, h = tip.offsetHeight;
      var x = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2));
      var y = r.top - h - 10;
      if (y < 40) y = r.bottom + 10;
      tip.style.transform = "translate(" + Math.round(x) + "px," + Math.round(y) + "px)";
      tip.classList.add("is-on");
    }

    // Only one day stands out at a time. "undo" puts the last one back.
    var on = null, undo = null, leaving = 0;
    function clear() {
      clearTimeout(leaving);
      leaving = 0;
      if (undo) undo();
      on = undo = null;
      tip.classList.remove("is-on");
    }
    // The gaps between days are 3px wide, so wait a moment before letting go of one: moving
    // to its neighbour shouldn't make the tooltip blink.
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

    // The flat graph, the line and the cross: each day or dot carries its words in a <title>.
    // That's also the browser's own slow tooltip, so it's taken out while ours is showing.
    function overMark(e) {
      var mark = e.target;
      var title = mark.querySelector && mark.querySelector("title");
      if (mark === on) { pick(mark); return; }
      if (!title || !/^(rect|circle)$/.test(mark.tagName)) { leave(); return; }
      pick(mark, title.textContent, mark.getBoundingClientRect(), function () {
        title.remove();
        var copy = mark.cloneNode(false);
        copy.classList.add("cell-lift");
        mark.ownerSVGElement.appendChild(copy); // last, so it's on top of its neighbours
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

    // The 3D and ASCII graphs are pictures, so the drawing says which day is under the cursor.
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
    if (bars) bars.onTurn(clear); // the bar has moved out from under its tooltip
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

  // ===== Terminal page: the nvim session =====
  //
  // Plays the session live: type `nvim codingsqurl.cpp`, nvim opens, the program is
  // typed in with syntax colours, Esc, :wq, then it's compiled and run. terminal.html
  // holds the finished session for everyone this doesn't run for. The program is real
  // (it compiles with g++ -std=c++17 and prints exactly what's shown); keep it in step
  // with the copy in terminal.html.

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

  // How many times faster the program is typed than a person would. Only the code itself:
  // the shell commands, nvim's :wq and the pauses between steps keep their own timings.
  var CODE_SPEED = 3;

  // Splits a line of C++ into coloured pieces: [{ cls, text }]. Leading spaces come out
  // as their own piece, flagged indent, since nvim's autoindent puts them in at once.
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
    // nvim gets the editor (.term-screen); the shell has its own pane, the term:// split.
    var box = $(".term-screen");
    var shellBox = $("#term .term-out");
    if (!box || !shellBox) return null;

    var fallback = box.innerHTML;
    var fileRows = box.querySelectorAll("li").length || 18;
    var shellFallback = shellBox ? shellBox.innerHTML : "";
    var STOP = {};
    var alive = true;
    var stopConfetti = null;

    // Screen readers get the finished session; the animation is hidden from them.
    var sr = document.createElement("div");
    sr.className = "term-sr";
    sr.innerHTML = fallback + shellFallback;
    box.parentNode.insertBefore(sr, box);
    // The box itself isn't hidden: on phones long lines scroll sideways in it, so it has to be
    // somewhere the keyboard can go. The show plays on a stage inside it.
    box.textContent = "";
    var screen = document.createElement("div");
    screen.setAttribute("aria-hidden", "true");
    box.appendChild(screen);
    // The shell's box works the same way: the keyboard can reach it, and the show is inside.
    shellBox.textContent = "";
    var shell = document.createElement("div");
    shell.setAttribute("aria-hidden", "true");
    shellBox.appendChild(shell);

    // The statusline is nvim's, as on the home page: the mode, the file (with [+] while
    // it's unsaved), the command line and the cursor's position.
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
    // The editor's cursorline and gutter follow the line being typed (see "The nvim
    // session" below).
    function cursorOn(el) { if (window.__ideCursor) window.__ideCursor(el); }

    // On phones the terminal is a sheet: it opens for the shell parts so the output is
    // seen, and closes again for nvim, which is in the editor behind it.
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

    // ---- zsh ----
    // The same prompt as the home page's terminal: squrl@web, the folder, $.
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

    // ---- nvim ----
    // The file is typed straight into the editor, one line per row of the gutter. No box,
    // no second statusline: the page's own gutter, cursorline and statusline are nvim's.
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

      setMode("INSERT");              // i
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

      setMode("NORMAL");              // Esc
      await wait(800);

      setMode("COMMAND");             // :wq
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

    // ---- boot ----
    // Before the shell, the editor fills with code glyphs that settle away top to bottom,
    // the same noise the home page's intro resolves out of. It's as tall as the file, on
    // the same line grid, so nothing jumps when nvim opens.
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
        await boot();                 // starts at once, so the finished session never shows
        shell.textContent = "";
        statusMode("TERMINAL");
        termSheet(true);
        await wait(250);
        await run("nvim codingsqurl.cpp");
        await wait(350);
        termSheet(false);
        await nvim("codingsqurl.cpp", CPP);

        // The file stays open in the editor; the shell carries on in its pane.
        statusMode("TERMINAL");
        termSheet(true);

        await run("g++ -std=c++17 -o codingsqurl codingsqurl.cpp");
        statusCmd("");
        await wait(900);              // compiling
        await run("./codingsqurl");
        await wait(250);
        say("coffee && code", "t-ok");
        await wait(600);
        say("there's no place like 127.0.0.1", "t-punchline");
        stopConfetti = confetti();
        await wait(500);
        prompt();                     // waiting for the next command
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

  // Confetti in the site's colours, shot up from the two bottom corners of the screen,
  // falling back down through the page. It's drawn on a canvas laid over the page
  // that clicks pass straight through, and the canvas is removed once the last piece
  // has fallen away. Returns a function that stops it early.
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
        var v = speed * (0.25 + Math.random() * 0.9);  // a wide mix, so pieces land near and far
        pieces.push({
          x: x, y: y,
          vx: Math.cos(a) * v, vy: Math.sin(a) * v,
          w: 6 + Math.random() * 6, h: 4 + Math.random() * 6,
          round: Math.random() < 0.25,
          color: (Math.random() * COLORS.length) | 0,  // its place in COLORS
          spin: Math.random() * Math.PI * 2, spinV: (Math.random() - 0.5) * 0.3,
          flip: Math.random() * Math.PI * 2, flipV: 0.08 + Math.random() * 0.12,
          sway: Math.random() * Math.PI * 2, swayV: 0.03 + Math.random() * 0.04,
          fall: 1.4 + Math.random() * 1.6,       // top falling speed: light pieces float
          life: 0
        });
      }
    }

    // Two shots, one from each bottom corner, fired up and in towards the middle like
    // confetti cannons. The pieces fly up the page, slow at the top, then tumble back
    // down. (Upward is a negative angle, since the canvas measures y downwards.)
    var volleys = [setTimeout(function () {
      fire(0, H + 10, 220, -64, 34, 36);
      fire(W, H + 10, 220, -116, 34, 36);
    }, 0)];

    var raf = 0;
    var last = performance.now();
    function frame(now) {
      var dt = Math.min((now - last) / 16.67, 3); // in 60fps frames, so speed doesn't depend on the screen
      last = now;
      ctx.clearRect(0, 0, W, H);
      for (var i = pieces.length - 1; i >= 0; i--) {
        var p = pieces[i];
        p.life += dt;
        p.vy += 0.12 * dt;                        // gentle gravity
        p.vx *= Math.pow(0.985, dt);              // air
        if (p.vy > p.fall) p.vy += (p.fall - p.vy) * 0.08 * dt;  // eases to its top falling speed
        p.sway += p.swayV * dt;
        p.x += (p.vx + Math.sin(p.sway) * 1.4) * dt;
        p.y += p.vy * dt;
        p.spin += p.spinV * dt;
        p.flip += p.flipV * dt;
        if (p.y > H + 40 || p.life > 1500) { pieces.splice(i, 1); continue; }

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.spin);
        ctx.scale(1, Math.cos(p.flip));          // tumbling: the piece turns edge-on and back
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

  // The activity graph's sweep (see "Full motion"): gets it ready, waiting at the start.
  // Returns { play, undo }.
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

    // Every point starts flat on the baseline; ys holds where each one is right now.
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

    // Only what the scanner has passed is visible.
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

    // The scanner: a soft beam down to the baseline and a glowing head riding the line.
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

    // The sweep lands: the scanner fades, the shading fills, and today keeps beating.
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

  // ===== The nvim session =====
  // The HTML lays each page out like an agentic coding session in Neovim. This draws
  // the parts that need a script:
  // - the gutter's relative line numbers, the cursorline and a thin scrollbar
  // - the statusline: how far down you are, and the mode
  // - the terminal: a command runs the first time you reach each section. What it prints
  //   is read from the page, so it's always the same as what's on screen.
  // - the agent: it replays its opening on the home page, then answers questions. If the
  //   answer is on this page it jumps there; if not, it reads the page that has it and links
  //   to it. Its answers are always read from the site; nothing is made up.
  // - on phones, the agent and terminal open as sheets from the statusline.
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

    // The sections of the open page, top to bottom, and the terminal command each one runs.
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
    // (Once the page has been swapped, whatever was waiting never goes on.)
    var wait = function (ms) {
      return new Promise(function (r) { setTimeout(function () { if (!life.over) r(); }, reduce ? 0 : ms); });
    };

    // ----- What the terminal runs for each section -----
    // Each is given the page to read from ("doc").
    var projects = function (doc) { return texts("#work .card h3", doc); };

    var COMMANDS = {
      strengths: function (doc) { return ["grep '^##' README.md", texts(".strength h3", doc).map(function (t) { return "## " + t; })]; },
      latest: function (doc) { return ["ls ~/projects/latest", [{ text: projects(doc).join("  "), cls: "out-blue" }]]; },
      about: function (doc) { return ["whatis coding_squrl", ["coding_squrl (1) - " + text($("#about .qa dd", doc))]]; }
    };

    // Where each topic's answer lives: the page, and the section (or list) on it.
    var TOPICS = {
      work: { page: "work", at: "#work" },
      strengths: { page: "home", at: "#strengths" },
      tools: { page: "activity", at: ".chips" },
      activity: { page: "activity", at: "#activity" },
      // The work page ends with the contact section too, so there's no need to leave it.
      contact: { page: here === "work" ? "work" : "contact", at: "#contact" },
      about: { page: "home", at: "#about" }
    };

    // The terminal page has a few topics of its own, answered from the program itself (CPP),
    // and no commands to run as you scroll (its terminal plays the session instead).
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

    // ----- Mode, in the statusline -----
    var busy = 0;
    function setMode(name) {
      if (!mode) return;
      mode.textContent = name;
      mode.setAttribute("data-mode", name);
    }
    function work(name) { busy++; setMode(name); }
    function done() { busy = Math.max(0, busy - 1); if (!busy) setMode("NORMAL"); }

    // ----- Terminal -----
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
          // Keep the last 60 lines, like a scrollback limit.
          while (termOut.children.length > 60) termOut.removeChild(termOut.firstChild);
          termOut.scrollTop = termOut.scrollHeight;
          done();
          return wait(300);
        });
      });
    }

    // ----- Agent -----
    function add(cls, html) {
      var el = document.createElement("div");
      el.className = cls;
      if (html !== undefined) el.innerHTML = html;
      log.appendChild(el);
      log.scrollTop = log.scrollHeight;
      return el;
    }
    // Writes text in a word at a time, like a model streaming its answer.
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
      // The links go back in once it's all written.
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

    // Moves the editor to a topic's section, if it's on this page, and runs its command.
    function jump(topic) {
      var t = TOPICS[topic];
      if (!t || t.page !== here) return;
      add("msg-tool", "<b>Jump</b> " + PAGES[here].file);
      closeSheets();
      var target = $(t.at);
      if (target) target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
      run(topic);
    }

    // ----- Answers -----
    // brain.js works out the answer from what's on the site's own pages, right here in the
    // browser. See the top of that file for how it stays honest and what it refuses.
    var facts = null;
    function readFacts() {
      if (facts) return facts;
      // Everything but the resume, which only repeats what the other pages say.
      var names = Object.keys(PAGES).filter(function (n) { return n !== "resume"; });
      facts = Promise.all(names.map(function (n) { return readPage(n).catch(function () { return null; }); })).then(function (docs) {
        if (docs.indexOf(null) >= 0) facts = null; // a page didn't load, so try again next time
        var pages = {};
        names.forEach(function (n, i) { if (docs[i]) pages[n] = docs[i]; });
        return window.Brain.read(pages);
      });
      return facts;
    }
    function findAnswer(question) {
      return readFacts().then(function (f) {
        var r = window.Brain.answer(question, f);
        // The terminal page's own topics, unless it's something to refuse.
        var mine = r.kind !== "refuse" && LOCAL.filter(function (l) { return l[1].test(question.toLowerCase()); })[0];
        return mine ? { kind: "answer", topic: mine[0], parts: [mine[2]] } : r;
      });
    }

    // Puts an answer on the page, a word at a time. Everything goes in as text, and a link is a
    // real element with a checked address, so nothing in an answer can become HTML.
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

    // Shows an answer: goes to its section if that's on this page, or links to the page it's on.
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
          // If the optional AI is switched on, it only gets questions the site's own answers
          // don't cover. Refusals and "this site doesn't say" never reach it.
          if (ENDPOINT && r.open) {
            return askModel(question).then(function (parts) { t.stop(); return speak(parts); }, function () { t.stop(); return give(r); });
          }
          t.stop();
          return give(r).then(function () {
            // "run it again" (terminal page): answer, then reload straight into the session
            // (the #run skips the intro).
            if (r.topic === "again") setTimeout(function () { location.hash = "run"; location.reload(); }, reduce ? 0 : 700);
          });
        }).catch(function () {
          t.stop();
          return speak(["Something went wrong there. Try again, or email ", { text: "squrl@codingsqurl.com", href: "mailto:squrl@codingsqurl.com" }, "."]);
        }).then(done);
      });
    }

    // ----- The optional AI -----
    // Off unless a page's agent-endpoint meta tag has an address (agent/worker.js, on
    // Cloudflare's free plan). Its words are shown as plain text, never as HTML.
    var endpointTag = $('meta[name="agent-endpoint"]');
    var ENDPOINT = endpointTag ? endpointTag.getAttribute("content") : "";
    var turns = []; // the last few questions and answers, for follow-ups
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

    // The suggestions are links to their pages; with the script, they ask instead.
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
      // Typing :terminal here opens the terminal page, like a command in nvim, and
      // :colorscheme quiet (or rasta) changes the colours.
      // Capitals and a missing colon are fine, since touch keyboards make both easy to do.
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

    // ----- Phones: the agent and terminal as sheets -----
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
    // The statusline's links go somewhere else, so an open sheet gets out of the way.
    $$(".ll-link").forEach(function (a) { a.addEventListener("click", closeSheets); });
    listen(document, "keydown", function (e) {
      if (e.key === "Escape") closeSheets();
    });
    life.atEnd(closeSheets);

    // ----- Gutter, cursorline, scrollbar and statusline, as you scroll -----
    // measure() reads where everything is, only when something has changed size. place() runs
    // as you scroll: it works from those numbers and only moves things (transforms), so the
    // browser never has to lay the page out again in the middle of a scroll. It gives back how
    // far down the page is, because asking the browser again after moving things is slow.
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
    var at = null;      // what measure() found
    var shown = {};     // what's on screen now, so nothing is written twice

    // The line numbers count away from the cursor's line: 3 2 1 [12] 1 2 3. So it's one long
    // strip, counting down to the middle and up again, that slides to put its middle on the
    // cursor's line. Only the number in the middle ever changes.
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

    // The terminal page: the cursor sits on the line being typed (playTerminal tells it
    // which), not a third of the way down, and the code is kept on the gutter's grid so
    // every line of it has its own number.
    var code = isTerminal ? $(".term-screen", editor) : null;
    var cursorTarget = null;
    function snapCode() {
      if (!code) return;
      // Padding, not margin: a margin here would collapse into the window's own.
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
      snapCode();                     // the heading can settle after load; stay on the grid
      var all = document.documentElement.scrollHeight;
      var area = win - tab - bottom;
      at = {
        top: editor.getBoundingClientRect().top + y,
        lines: Math.ceil(editor.offsetHeight / LINE),
        cursor: tab + win * 0.33,     // how far down the window the cursor's line is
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
      // The band sits on the current line's row, so it lines up with its number. (Left at a
      // fixed height it drifts off the numbers by up to a line as the page scrolls.)
      slide(cursorEl, "band", (isTerminal ? 0 : at.top - y) + (cur - 1) * LINE);
      slide(strip, "strip", (cur - 1 - stripLines) * LINE);
      if (middle && shown.line !== cur) { shown.line = cur; middle.textContent = cur; }

      // Which section: the last one whose top is above the cursorline. Its command runs the
      // first time you get there. (The terminal page has none, so it skips this.)
      var section = SECTIONS[0];
      SECTIONS.forEach(function (s, i) { if (at.sections[i] - y <= at.cursor) section = s; });
      if (section && section !== lastSection) {
        lastSection = section;
        if (heroStarted || !isHome || !window.matchMedia(MOTION_OK).matches) run(section.run);
      }

      var pos = (y <= 2 ? "Top" : y >= at.max - 2 ? "Bot" : Math.round(y / at.max * 100) + "%") + "  " + cur + ":1";
      if (posEl && !isTerminal && shown.pos !== pos) posEl.textContent = shown.pos = pos;

      // The scrollbar: its size is how much of the page you can see.
      if (shown.thumb !== at.thumb) { shown.thumb = at.thumb; thumb.style.height = at.thumb + "px"; }
      slide(thumb, "bar", at.tab + (at.max > 0 ? y / at.max : 0) * (at.area - at.thumb));
      return y;
    }
    function refresh() { measure(); place(); }

    // (Browsers send this once a frame, just before drawing it.)
    listen(window, "scroll", function () {
      if (place() >= at.max - 1) playTheRest();
    }, { passive: true });
    listen(window, "resize", refresh);
    var settled = function () { refresh(); if (at.max <= 1) playTheRest(); };
    if (document.readyState === "complete") requestAnimationFrame(settled);
    else listen(window, "load", settled);
    if (document.fonts) document.fonts.ready.then(refresh);
    // The graphs, the project views and late pictures change the page's height.
    if ("ResizeObserver" in window) {
      var sizes = new ResizeObserver(refresh);
      sizes.observe(editor);
      sizes.observe(document.body);
      life.atEnd(function () { sizes.disconnect(); });
    }
    refresh();

    // ----- The agent's opening, typed out the first time in a visit -----
    var introDone = false;
    function intro() {
      if (introDone || reduce) return;
      // (The terminal page only gets here after its own show, which is once a visit already.)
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

  // The hero can start before this part of the file has run; then the intro waits here.
  if (ideIntroWanted) ideIntro();
  function ideIntro() {
    if (ide) ide.intro();
    else ideIntroWanted = true;
  }

  life.atEnd(function () { mm.revert(); });
}

// ===== Starting and stopping =====
// Page.start() sets up the page that's open, and Page.stop() ends everything it started.
// Page.read(address) gets another page of this site, parsed. It's kept for five minutes, so a
// tab you've pointed at, or the page the cube reads its days from, is there straight away.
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
    // If it didn't work, forget it, so the next try starts again.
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
