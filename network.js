// The network at the top of the activity page: me in the middle, my projects around me, and the
// languages, tools and topics each one uses, floating in 3D like Obsidian's graph view.
//
// It reads the plain list of links the server wrote into the page (Network.java) and draws
// it on a canvas, with no library. motion.js loads this file, only on the activity page. The
// canvas is see-through and fades out at its edges (style.css), so there's no box: the nodes
// drift in the page itself.
//
// - Drag to turn it, scroll or pinch to zoom, point at (or tap) a node to light up what it's
//   connected to. Clicking a project opens its GitHub page; clicking the middle opens Discord.
// - What's in front follows the pointer or finger, in every direction, as far as looking
//   straight down on it or straight up at it, and it stops there rather than turning over.
// - It fills most of the first screen, so there's always a way past it. On a phone, a swipe
//   that starts on the network turns it, and one that starts on the title or in the clear space
//   round it scrolls the page (see onNetwork). With a mouse, the wheel only zooms in from the
//   top of the page, and scrolls down as usual unless you've zoomed.
// - Projects that share a language, tool or topic are pulled together, because both are
//   pulled toward it.
// - Every link is also in the list underneath, for keyboards and screen readers. Moving to
//   one there lights up its node.
// - With less motion it stands still: no drifting, no fades. You can still turn and zoom it.

(function () {
  // A colour from the palette at the top of style.css, like cssColour("--net-hub").
  function cssColour(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }
  var INK, INK_DIM, PAGE;

  // Each kind of node: what it's called, and its colour (pickColours fills that in).
  var KINDS = {
    hub: { name: "Discord" },
    project: { name: "Projects" },
    language: { name: "Languages" },
    tool: { name: "Tools" },
    topic: { name: "Topics" }
  };
  function pickColours() {
    INK = cssColour("--c-ink");
    INK_DIM = cssColour("--c-ink-dim");
    PAGE = cssColour("--nv-bg");
    Object.keys(KINDS).forEach(function (k) { KINDS[k].colour = cssColour("--net-" + k); });
  }
  var MONO = '"IBM Plex Mono", ui-monospace, Menlo, monospace';
  var MAX_ZOOM = 5;
  var TILT = 0.28; // looking down on it a little, in radians
  var STEEPEST = Math.PI / 2; // straight down on it, or straight up at it
  var CLEAR = 44; // at least this much at each side always scrolls the page, in pixels
  var DRIFT = 0.07; // how fast it turns by itself, in radians a second

  function el(tag, className, text) {
    var made = document.createElement(tag);
    if (className) made.className = className;
    if (text) made.textContent = text;
    return made;
  }
  function clamp(value, low, high) { return Math.max(low, Math.min(high, value)); }
  function rgb(hex) {
    var n = parseInt(hex.slice(1), 16);
    return (n >> 16) + "," + ((n >> 8) & 255) + "," + (n & 255);
  }

  // ===== The nodes and links, from the list in the page =====
  function read(box) {
    var nodes = [], links = [], known = {};
    function add(kind, name, r, link) {
      var node = { kind: kind, name: name, r: r, link: link, near: [], light: 1, label: 0, x: 0, y: 0, z: 0 };
      nodes.push(node);
      return node;
    }
    function join(a, b, length) {
      links.push({ a: a, b: b, length: length, light: 0 });
      a.near.push(b);
      b.near.push(a);
    }
    var hubLink = box.querySelector(".network-hub");
    var hub = add("hub", hubLink.firstChild.textContent.split(" ")[0], 21, hubLink);
    var anchors = Array.prototype.slice.call(box.querySelectorAll("a[data-commits]"));
    var most = Math.max.apply(null, anchors.map(function (a) { return Number(a.dataset.commits); }).concat(1));
    anchors.forEach(function (a) {
      // The area goes up with the commits, not the width, so big ones aren't exaggerated.
      var project = add("project", a.firstChild.textContent, 6 + 7 * Math.sqrt(a.dataset.commits / most), a);
      join(hub, project, 92);
      [["language", "languages"], ["tool", "tools"], ["topic", "topics"]].forEach(function (pair) {
        (a.dataset[pair[1]] || "").split("|").filter(Boolean).forEach(function (name) {
          var key = pair[0] + ":" + name;
          if (!known[key]) known[key] = add(pair[0], name, 3, null);
          join(project, known[key], 46);
        });
      });
    });
    // Something several projects share is a little bigger.
    nodes.forEach(function (n) { if (!n.link) n.r = Math.min(6.5, 2.4 + 0.9 * n.near.length); });
    return { nodes: nodes, links: links, hub: hub };
  }

  // ===== Where everything goes =====
  // Nodes push each other away and links pull like springs, until it settles. It's worked out
  // before the first frame, and starts the same way each time, so it always looks the same.
  // It's done a few milliseconds at a time, so the page can answer in between; then done runs.
  function arrange(net, done) {
    var nodes = net.nodes;
    nodes.forEach(function (n, i) {
      n.vx = n.vy = n.vz = 0;
      if (n === net.hub) return;
      // Evenly spread over a ball, so nothing starts on top of anything else.
      var y = 1 - 2 * i / nodes.length, ring = Math.sqrt(1 - y * y), turn = i * 2.39996;
      var far = n.kind === "project" ? 90 : 140;
      n.x = Math.cos(turn) * ring * far;
      n.y = y * far;
      n.z = Math.sin(turn) * ring * far;
    });
    var step = 0, heat = 1;
    function settle() {
      for (var i = 0; i < nodes.length; i++) {
        for (var j = i + 1; j < nodes.length; j++) {
          var a = nodes[i], b = nodes[j];
          var dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
          var d2 = dx * dx + dy * dy + dz * dz + 1;
          // Projects push hardest, so each gets its own corner with its tools around it.
          var both = (a.link ? 2.6 : 1) * (b.link ? 2.6 : 1);
          var push = 1500 * both * heat / (d2 * Math.sqrt(d2));
          a.vx -= dx * push; a.vy -= dy * push; a.vz -= dz * push;
          b.vx += dx * push; b.vy += dy * push; b.vz += dz * push;
        }
      }
      net.links.forEach(function (l) {
        var dx = l.b.x - l.a.x, dy = l.b.y - l.a.y, dz = l.b.z - l.a.z;
        var d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
        var pull = 0.09 * heat * (d - l.length) / d;
        l.a.vx += dx * pull; l.a.vy += dy * pull; l.a.vz += dz * pull;
        l.b.vx -= dx * pull; l.b.vy -= dy * pull; l.b.vz -= dz * pull;
      });
      nodes.forEach(function (n) {
        if (n === net.hub) { n.vx = n.vy = n.vz = 0; return; } // the middle stays in the middle
        n.vx = (n.vx - n.x * 0.004 * heat) * 0.6; n.vy = (n.vy - n.y * 0.004 * heat) * 0.6; n.vz = (n.vz - n.z * 0.004 * heat) * 0.6;
        n.x += n.vx; n.y += n.vy; n.z += n.vz;
      });
    }
    (function some() {
      for (var from = performance.now(); step < 320 && performance.now() - from < 6; step++, heat *= 0.988) settle();
      if (step < 320) { setTimeout(some, 0); return; }
      fit(net);
      done();
    })();
  }

  function fit(net) {
    var nodes = net.nodes;
    var reach = Math.max.apply(null, nodes.map(function (n) { return Math.sqrt(n.x * n.x + n.y * n.y + n.z * n.z); })) || 1;
    // Sized to fit a ball 1 across the middle, with the inner ones let out a little so the
    // far-flung ones don't squeeze everything else together.
    nodes.forEach(function (n) {
      var far = Math.sqrt(n.x * n.x + n.y * n.y + n.z * n.z) / reach;
      var k = far ? Math.pow(far, 0.8) / far / reach : 0;
      n.x *= k; n.y *= k; n.z *= k;
    });
    // How far it really reaches sideways (at any turn) and up and down (at the opening tilt),
    // so it can fill the space it's given.
    net.across = net.high = 0.01;
    nodes.forEach(function (n) {
      var out = Math.sqrt(n.x * n.x + n.z * n.z);
      net.across = Math.max(net.across, out);
      net.high = Math.max(net.high, Math.abs(n.y) * Math.cos(TILT) + out * Math.sin(TILT));
    });
  }

  // A soft round light in one colour, drawn once and then stamped, which is much quicker than
  // blurring every node on every frame.
  function glow(colour) {
    var size = 128, stamp = el("canvas");
    stamp.width = stamp.height = size;
    var ctx = stamp.getContext("2d");
    var light = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    light.addColorStop(0, "rgba(" + rgb(colour) + ",0.9)");
    light.addColorStop(0.3, "rgba(" + rgb(colour) + ",0.34)");
    light.addColorStop(1, "rgba(" + rgb(colour) + ",0)");
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, size, size);
    return stamp;
  }

  // Draws the network into its box. Returns { show(on), stop() }, or null if this browser can't.
  window.projectNetwork = function (box) {
    var canvas = el("canvas");
    var ctx = canvas.getContext && canvas.getContext("2d");
    if (!ctx || !box.querySelector(".network-hub")) return null;

    var lessMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    var still = lessMotion.matches; // kept here, because asking the browser on every frame is slow
    var touch = window.matchMedia("(pointer: coarse)").matches;
    var net = read(box);
    var kinds = Object.keys(KINDS).filter(function (k) { return net.nodes.some(function (n) { return n.kind === k; }); });
    var stamps = {};
    function recolour() {
      pickColours();
      kinds.forEach(function (k) { stamps[k] = glow(KINDS[k].colour); });
    }
    recolour();
    var listening = new AbortController(); // for the listeners outside the box (see stop)
    window.addEventListener("colorscheme", function () { recolour(); if (ready && W) draw(); }, { signal: listening.signal });
    // Discord's logo, the same drawing as in the links pane.
    var logo = document.querySelector(".links-list .discord-web path");
    var logoPath = logo && window.Path2D ? new Path2D(logo.getAttribute("d")) : null;

    // ----- The parts around the drawing -----
    var stage = el("div", "network-stage");
    canvas.tabIndex = 0;
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", "My projects as a 3D network, with the languages, tools and topics they share. " +
      "The arrow keys turn it every way, and plus and minus zoom. The links are listed below.");
    stage.appendChild(canvas);
    var tools = el("div", "network-tools");
    function button(text, label, press) {
      var b = el("button", "", text);
      b.type = "button";
      b.setAttribute("aria-label", label);
      b.addEventListener("click", press);
      tools.appendChild(b);
      return b;
    }
    button("+", "Zoom in", function () { zoomTo(zoom * 1.5); });
    button("−", "Zoom out", function () { zoomTo(zoom / 1.5); });
    var pause = button("Pause", "Pause the drifting", function () {
      paused = !paused;
      pause.textContent = paused ? "Play" : "Pause";
      pause.setAttribute("aria-label", paused ? "Start the drifting" : "Pause the drifting");
      wake();
    });
    var key = el("ul", "network-key");
    key.setAttribute("aria-hidden", "true");
    kinds.forEach(function (k) {
      var item = el("li", "", KINDS[k].name);
      item.insertBefore(el("span", "network-" + k), item.firstChild);
      key.appendChild(item);
    });
    var note = el("p", "network-note");
    note.setAttribute("aria-live", "polite");
    var HINT = touch ? "Swipe it to turn it, or beside it to scroll. Pinch to zoom. Tap a project to see what it's made with, and again to open it."
      : "Drag to turn it, scroll to zoom. Click a project to open it.";
    note.textContent = HINT;
    var list = box.querySelector(".network-list");
    box.insertBefore(stage, list);
    var under = el("div", "network-foot");
    under.appendChild(key);
    under.appendChild(tools);
    box.insertBefore(under, list);
    box.insertBefore(note, list);
    box.classList.add("is-drawn");

    // ----- Turning, zooming and drawing -----
    var W = 0, H = 0;
    var top = 0, foot = 0, midY = 0, scale = 1;       // where the title ends, the middle, and how big nodes are
    var wide = 0, tall = 0;                 // how many pixels the network's 1 is, across and up
    var yaw = 0.5, pitch = TILT, zoom = 1, panX = 0, panY = 0;
    var zoomGoal = 1, aim = { x: 0, y: 0 }; // where the zoom is heading, and the spot it keeps still
    var spinX = 0, spinY = 0;               // what's left of a flick
    var grown = still ? 1 : 0;      // 0..1: it opens out from the middle the first time
    var picked = null, pickedBy = "";       // the lit node, and what lit it: "mouse", "tap" or "key"
    var showing = false, ready = false, visible = false, scrolling = 0, paused = false, turned = false;
    var frame = 0, before = 0, clock = 0, drifting = false;

    function size() {
      W = stage.clientWidth;
      if (!W) return false;
      H = stage.clientHeight; // style.css says how tall
      // The title floats over the top, so the network keeps to the space under it.
      var words = document.querySelector(".network-words .lead");
      var under = words ? words.getBoundingClientRect().bottom - stage.getBoundingClientRect().top : 0;
      top = clamp(under, 0, H * 0.5);
      foot = H * 0.94; // the last bit is where it fades into the page
      midY = (top + foot) / 2;
      scale = clamp(Math.min(W, foot - top) / 420, 0.85, 1.5);
      var dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return true;
    }

    // Where each node lands on screen, how near it is (0 far, 1 near) and how big it looks.
    function place() {
      var cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
      // As wide as the box allows and as tall as it allows, so it's never a small ball in a
      // wide box. The room at the sides is for the names.
      tall = ((foot - top) / 2 - 30) / net.high;
      wide = Math.min((W / 2 - Math.min(110, W * 0.13)) / net.across, tall * 1.9);
      var open = 1 - Math.pow(1 - grown, 3);
      net.nodes.forEach(function (n, i) {
        // Each node bobs a little on its own, so it floats rather than spins like a globe.
        var bob = n === net.hub || still ? 0 : 0.012;
        var x = n.x + bob * Math.sin(clock * 0.6 + i * 1.7);
        var y = n.y + bob * 1.6 * Math.sin(clock * 0.5 + i * 2.3);
        var z = n.z + bob * Math.cos(clock * 0.55 + i);
        var rx = x * cy - z * sy, rz = x * sy + z * cy;
        var ry = y * cp - rz * sp, near = y * sp + rz * cp;
        var k = 2.9 / (2.9 - near) * open;
        n.sx = W / 2 + panX + rx * wide * k * zoom;
        n.sy = midY + panY + ry * tall * k * zoom;
        n.near01 = clamp((near + 1) / 2, 0, 1);
        n.depth = near;
        n.sr = n.r * (0.72 + 0.42 * n.near01) * Math.pow(zoom, 0.6) * (0.4 + 0.6 * open) * scale;
      });
    }

    // Turns it so that what's in front moves right and down by these, in radians.
    function turn(right, down) {
      yaw -= right;
      pitch = clamp(pitch - down, -STEEPEST, STEEPEST);
    }

    // Whether a finger here is on the network, rather than on the title or in the clear space
    // round it. It's the oval the network turns in, so it's the same whichever way it's turned.
    function onNetwork(at) {
      var x = (at.x - W / 2) / Math.min(W / 2 - CLEAR, wide * net.across + 24);
      var y = (at.y - midY) / ((foot - top) / 2 - 16);
      return x * x + y * y < 1;
    }

    // Starts from the side where the projects and the middle are furthest apart on screen, so
    // the first look isn't of one hiding another.
    function bestSide() {
      var main = net.nodes.filter(function (n) { return n.link; }), best = yaw, most = -1;
      var full = grown;
      grown = 1;
      for (var side = 0; side < Math.PI * 2; side += 0.2) {
        yaw = side;
        place();
        var least = Infinity;
        main.forEach(function (a, i) {
          main.slice(i + 1).forEach(function (b) {
            least = Math.min(least, Math.hypot(a.sx - b.sx, (a.sy - b.sy) * 1.5) - a.sr - b.sr);
          });
        });
        if (least > most) { most = least; best = side; }
      }
      grown = full;
      yaw = best - DRIFT; // it turns into the best view as it opens
    }

    function lit(n) { return !picked || n === picked || picked.near.indexOf(n) >= 0; }

    function hits(boxes, x0, y0, x1, y1) {
      return boxes.some(function (b) { return x1 > b[0] && x0 < b[2] && y1 > b[1] && y0 < b[3]; });
    }

    // Names: me and the projects always, the rest once you zoom in or light them up. Nearer and
    // more important ones go first, and a name that would cover another waits.
    function chooseLabels() {
      // Nothing's name goes over the middle.
      var edge = W * 0.06; // clear of where the sides fade out
      var hub = net.hub, taken = [[hub.sx - hub.sr, hub.sy - hub.sr, hub.sx + hub.sr, hub.sy + hub.sr]];
      var rank = function (n) { return (n === picked ? 8 : 0) + (n === net.hub ? 4 : n.link ? 2 : 0) + (picked && lit(n) ? 3 : 0) + n.near01; };
      net.nodes.slice().sort(function (a, b) { return rank(b) - rank(a); }).forEach(function (n) {
        var wanted = picked ? lit(n) : n.link || zoom > 1.45;
        n.font = (n === net.hub ? 14 : n.link ? 13 : 12) + "px " + MONO;
        if (n.fontWas !== n.font || !n.wide) {
          ctx.font = n.font;
          n.wide = ctx.measureText(n.name).width;
          n.fontWas = n.font;
        }
        // One that's showing gets a little slack, so names don't flicker as they brush past.
        var slack = n.label > 0.5 ? 3 : -2;
        // Under its node if there's room, or else above it, or to one side. It tries the place
        // it's in now first, so it doesn't hop about.
        var places = [
          [n.sx - n.wide / 2, n.sy + n.sr + 4], [n.sx - n.wide / 2, n.sy - n.sr - 20],
          [n.sx + n.sr + 7, n.sy - 8], [n.sx - n.sr - 7 - n.wide, n.sy - 8]
        ];
        var tries = [n.side || 0, 0, 1, 2, 3], clear = false, x = 0, y = 0;
        for (var t = 0; t < tries.length && !clear; t++) {
          x = places[tries[t]][0];
          y = places[tries[t]][1];
          // A name near an edge slides in, rather than being cut off.
          if (tries[t] < 2 && n.sx > 0 && n.sx < W) x = clamp(x, edge, W - n.wide - edge);
          else if (tries[t] > 1 && (x < edge || x + n.wide > W - edge)) continue;
          clear = !hits(taken, x + slack, y + slack, x + n.wide - slack, y + 16 - slack);
          if (clear) n.side = tries[t];
        }
        // The lit one and the middle always have their name, whatever it covers.
        if (!clear && (n === picked || n === hub)) {
          clear = true;
          x = clamp(places[0][0], edge, W - n.wide - edge);
          y = places[0][1];
        }
        n.lx = x;
        n.ly = y;
        n.labelGoal = wanted && clear ? 1 : 0;
        if (n.labelGoal) taken.push([x, y, x + n.wide, y + 16]);
      });
    }

    function draw() {
      ctx.clearRect(0, 0, W, H);
      // The links, under everything.
      ctx.lineCap = "round";
      net.links.forEach(function (l) {
        var far = (l.a.near01 + l.b.near01) / 2;
        var quiet = (l.a === net.hub ? 0.3 : 0.2) * (0.45 + 0.8 * far);
        ctx.globalAlpha = clamp(quiet * Math.min(l.a.light, l.b.light) + 0.65 * l.light, 0, 1);
        ctx.strokeStyle = KINDS[l.a === net.hub ? "hub" : l.b.kind].colour;
        ctx.lineWidth = 1 + 0.6 * l.light;
        ctx.beginPath();
        ctx.moveTo(l.a.sx, l.a.sy);
        ctx.lineTo(l.b.sx, l.b.sy);
        ctx.stroke();
      });
      // The nodes, far ones first so near ones cover them.
      net.nodes.slice().sort(function (a, b) { return a.depth - b.depth; }).forEach(function (n) {
        var strong = (n === net.hub ? 1 : 0.5 + 0.5 * n.near01) * n.light;
        var halo = n.sr * (n === net.hub ? 4.4 : n.link ? 3.6 : 4.4) * (n === picked ? 1.35 : 1);
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = strong;
        ctx.drawImage(stamps[n.kind], n.sx - halo, n.sy - halo, halo * 2, halo * 2);
        ctx.globalCompositeOperation = "source-over";
        // Solid underneath, so the links don't show through a dimmed node.
        ctx.globalAlpha = 1;
        ctx.fillStyle = PAGE;
        ctx.beginPath();
        ctx.arc(n.sx, n.sy, n.sr, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.25 + 0.75 * strong;
        ctx.fillStyle = KINDS[n.kind].colour;
        ctx.fill();
        if (n === net.hub && logoPath) {
          var s = n.sr * 1.25 / 24;
          ctx.save();
          ctx.translate(n.sx - 12 * s, n.sy - 12 * s);
          ctx.scale(s, s);
          ctx.fillStyle = PAGE;
          ctx.fill(logoPath);
          ctx.restore();
        }
        if (n === picked) {
          ctx.globalAlpha = 1;
          ctx.strokeStyle = INK;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(n.sx, n.sy, n.sr + 3, 0, Math.PI * 2);
          ctx.stroke();
        }
      });
      // The names, with a dark edge so they read over a link.
      ctx.textBaseline = "top";
      ctx.lineJoin = "round";
      net.nodes.forEach(function (n) {
        if (n.label < 0.02) return;
        ctx.globalAlpha = n.label * grown;
        ctx.font = n.font;
        ctx.lineWidth = 4;
        ctx.strokeStyle = "rgba(" + rgb(PAGE) + ",0.85)";
        ctx.strokeText(n.name, n.lx, n.ly);
        ctx.fillStyle = n.link ? INK : INK_DIM;
        ctx.fillText(n.name, n.lx, n.ly);
      });
      ctx.globalAlpha = 1;
    }

    // Moves a value toward where it's going, at the same speed on any screen. True while it moves.
    function ease(thing, name, goal, dt, speed) {
      var gap = goal - thing[name];
      if (still || Math.abs(gap) < 0.004) { thing[name] = goal; return false; }
      thing[name] += gap * (1 - Math.exp(-speed * dt));
      return true;
    }

    function keepInside() {
      // Zoomed out it's centred; zoomed in you can move as far as the edges.
      var roomX = (zoom - 1) * W * 0.5, roomY = (zoom - 1) * H * 0.5;
      panX = clamp(panX, -roomX, roomX);
      panY = clamp(panY, -roomY, roomY);
    }

    function tick(now) {
      frame = 0;
      if (!showing || !ready || !visible || document.hidden) { before = 0; return; }
      if (!W && !size()) return;
      // Still while the page is scrolling, so the scrolling gets all the time there is.
      if (scrolling && !fingers.length && zoom === zoomGoal) { before = 0; return; }
      // Drifting this slowly, 30 frames a second looks the same on a phone and saves its battery.
      if (touch && drifting && now - before < 30) { wake(); return; }
      var dt = before ? Math.min(0.05, (now - before) / 1000) : 0.016;
      before = now;
      var moving = false;

      // It holds still while something's lit, so what you're pointing at doesn't slip away.
      drifting = !still && !paused && !picked && !fingers.length;
      if (drifting) {
        clock += dt;
        yaw += DRIFT * dt;
      }
      if (grown < 1) { grown = Math.min(1, grown + dt / 1.3); moving = true; }
      if (!fingers.length && (Math.abs(spinX) > 0.02 || Math.abs(spinY) > 0.02) && !still) {
        turn(spinX * dt, spinY * dt);
        spinX *= Math.exp(-3.5 * dt);
        spinY *= Math.exp(-3.5 * dt);
        moving = true;
      }
      if (zoom !== zoomGoal) {
        var was = zoom;
        if (still || Math.abs(zoomGoal - zoom) < 0.003) zoom = zoomGoal;
        else { zoom += (zoomGoal - zoom) * (1 - Math.exp(-14 * dt)); moving = true; }
        // The spot under the cursor stays under the cursor.
        panX = aim.x - (aim.x - panX) * zoom / was;
        panY = aim.y - (aim.y - panY) * zoom / was;
        keepInside();
      }

      place();
      chooseLabels();
      net.nodes.forEach(function (n) {
        if (ease(n, "light", lit(n) ? 1 : 0.16, dt, 12)) moving = true;
        if (ease(n, "label", n.labelGoal, dt, 9)) moving = true;
      });
      net.links.forEach(function (l) {
        if (ease(l, "light", picked && (l.a === picked || l.b === picked) ? 1 : 0, dt, 12)) moving = true;
      });
      draw();
      if (moving || drifting) wake(); else before = 0;
      if (moving) drifting = false; // something else is moving too, so every frame counts
    }
    // Draws the next frame. When nothing's moving it isn't asked for, so it costs nothing.
    function wake() { if (!frame && !listening.signal.aborted) frame = requestAnimationFrame(tick); }

    function zoomTo(goal, x, y) {
      goal = clamp(goal, 1, MAX_ZOOM);
      aim.x = x == null ? 0 : x - W / 2;
      aim.y = y == null ? 0 : y - midY;
      zoomGoal = goal;
      wake();
    }

    // ----- Lighting up a node -----
    function describe(n) {
      if (n === net.hub) return "Message me on Discord.";
      if (!n.link) {
        var users = n.near.map(function (p) { return p.name; });
        return n.name + ": used in " + users.join(", ") + ".";
      }
      var made = n.near.filter(function (m) { return m !== net.hub; }).map(function (m) { return m.name; });
      var count = Number(n.link.dataset.commits);
      var said = [];
      if (count) said.push(count.toLocaleString("en-US") + (count === 1 ? " commit" : " commits") + " on main");
      if (made.length) said.push("made with " + made.join(", "));
      return n.name + (said.length ? ": " + said.join(", ") : ": just getting started") + ".";
    }
    function pick(n, by) {
      if (n === picked) { if (n) pickedBy = by; return; }
      picked = n;
      pickedBy = n ? by : "";
      note.textContent = n ? describe(n) : HINT;
      canvas.classList.toggle("is-link", !!(n && n.link));
      wake();
    }
    // The node at a point: the nearest one to it, with some room for error (more for a finger).
    function nodeAt(x, y, room) {
      var best = null, least = Infinity;
      net.nodes.forEach(function (n) {
        var gap = Math.hypot(n.sx - x, n.sy - y) - n.sr;
        // A far node hidden behind a nearer one shouldn't win.
        var score = Math.max(gap, 0) - n.depth * 0.5;
        if (gap <= room && score < least) { least = score; best = n; }
      });
      return best;
    }
    function spot(e) {
      var r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }

    // ----- Mouse and fingers -----
    var fingers = []; // the ones on the canvas now: { id, x, y }
    var moved = 0, pinch = 0, last = 0, scrolled = 0;
    var held = false; // the network has this drag, so it turns every way and the page stays put
    function finger(id) { return fingers.filter(function (f) { return f.id === id; })[0]; }
    function gap() { return Math.hypot(fingers[0].x - fingers[1].x, fingers[0].y - fingers[1].y); }

    canvas.addEventListener("pointerdown", function (e) {
      if (e.button) return;
      var at = spot(e);
      if (!fingers.length) {
        moved = 0;
        // A swipe while the page is still moving is someone scrolling past, so it carries on.
        held = e.pointerType === "mouse" || (!scrolling && onNetwork(at));
      }
      fingers.push({ id: e.pointerId, x: at.x, y: at.y });
      if (fingers.length === 2) { pinch = gap(); moved = 99; held = true; }
      spinX = spinY = 0;
      last = e.timeStamp;
      canvas.setPointerCapture(e.pointerId);
      wake();
    });
    canvas.addEventListener("pointermove", function (e) {
      var at = spot(e), f = finger(e.pointerId);
      scrolled = 0; // the pointer is really on the graph now, not just scrolled over
      if (!f) {
        if (e.pointerType === "mouse") pick(nodeAt(at.x, at.y, 8), "mouse");
        return;
      }
      var dx = at.x - f.x, dy = at.y - f.y;
      f.x = at.x;
      f.y = at.y;
      moved += Math.abs(dx) + Math.abs(dy);
      if (fingers.length === 2) {
        var now = gap(), midX = (fingers[0].x + fingers[1].x) / 2, handY = (fingers[0].y + fingers[1].y) / 2;
        if (pinch) {
          var next = clamp(zoom * now / pinch, 1, MAX_ZOOM);
          panX = midX - W / 2 - (midX - W / 2 - panX) * next / zoom + dx / 2;
          panY = handY - midY - (handY - midY - panY) * next / zoom + dy / 2;
          zoom = zoomGoal = next;
          keepInside();
        }
        pinch = now;
      } else if (fingers.length === 1 && moved > 5) {
        // Zoomed in, a drag turns it more gently.
        var turnX = dx * 0.007 / Math.sqrt(zoom), turnY = dy * 0.006 / Math.sqrt(zoom);
        if (!held) turnY = 0; // up and down is the page's scroll
        turn(turnX, turnY);
        var took = Math.max(8, e.timeStamp - last) / 1000;
        spinX = clamp(turnX / took, -4, 4);
        spinY = clamp(turnY / took, -4, 4);
      }
      last = e.timeStamp;
      wake();
    });
    function lift(e) {
      fingers = fingers.filter(function (f) { return f.id !== e.pointerId; });
      pinch = 0;
      if (e.timeStamp - last > 80) spinX = spinY = 0; // it was let go, not flicked
      wake();
    }
    canvas.addEventListener("pointerup", lift);
    canvas.addEventListener("pointercancel", function (e) { moved = 99; lift(e); });
    canvas.addEventListener("pointerleave", function () { if (pickedBy === "mouse" && !fingers.length) pick(null); });
    canvas.addEventListener("click", function (e) {
      if (moved > 5) return; // that was a drag
      var at = spot(e), byFinger = e.pointerType ? e.pointerType !== "mouse" : touch;
      var n = nodeAt(at.x, at.y, byFinger ? 16 : 8);
      // A finger can't point first, so its first tap lights a project up and the next one opens
      // it. The middle opens straight away.
      var again = n && n === picked && pickedBy === "tap";
      pick(n, byFinger ? "tap" : "mouse");
      // The list's own link does the opening, so it's the same address and the same new tab.
      if (n && n.link && (!byFinger || again || n === net.hub)) n.link.click();
    });

    // The wheel zooms, but scrolling the page comes first. It only zooms once the mouse has
    // moved on the graph since the last scroll, and, coming back up, once the page is at the
    // top. Zoomed right out, scrolling down goes down the page.
    window.addEventListener("scroll", function () {
      scrolled = 1;
      clearTimeout(scrolling);
      scrolling = setTimeout(function () { scrolling = 0; wake(); }, 150);
    }, { passive: true, signal: listening.signal });
    canvas.addEventListener("wheel", function (e) {
      if (scrolled && !e.ctrlKey) return; // ctrlKey is also how a trackpad pinch arrives
      var goal = clamp(zoomGoal * Math.exp(-clamp(e.deltaY * (e.deltaMode ? 16 : 1), -120, 120) * (e.ctrlKey ? 0.012 : 0.0035)), 1, MAX_ZOOM);
      if (goal === zoomGoal && !e.ctrlKey) return;
      if (zoomGoal === 1 && window.scrollY > 4 && !e.ctrlKey) return;
      e.preventDefault();
      var at = spot(e);
      zoomTo(goal, at.x, at.y);
    }, { passive: false });
    // Two fingers are for the graph, so the page doesn't zoom or scroll as well. One that has hold
    // of the network keeps the page still too, from its first move: any later and the page would
    // already be scrolling. (Not from its touchstart, or a tap would never become a click.)
    canvas.addEventListener("touchstart", function (e) { if (e.touches.length > 1 && e.cancelable) e.preventDefault(); }, { passive: false });
    canvas.addEventListener("touchmove", function (e) {
      if (!held && e.touches.length < 2) return;
      if (e.cancelable) e.preventDefault();
      else held = false; // the page is already scrolling
    }, { passive: false });

    // ----- Keyboard -----
    canvas.addEventListener("keydown", function (e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      var way = { ArrowLeft: [-0.15, 0], ArrowRight: [0.15, 0], ArrowUp: [0, -0.12], ArrowDown: [0, 0.12] }[e.key];
      if (way) { turn(way[0], way[1]); wake(); }
      else if (e.key === "+" || e.key === "=") zoomTo(zoomGoal * 1.3);
      else if (e.key === "-") zoomTo(zoomGoal / 1.3);
      else return;
      e.preventDefault();
    });
    net.nodes.forEach(function (n) {
      if (!n.link) return;
      n.link.addEventListener("focus", function () { if (n.link.matches(":focus-visible")) pick(n, "key"); });
      n.link.addEventListener("blur", function () { if (pickedBy === "key") pick(null); });
      n.link.addEventListener("pointerenter", function (e) { if (e.pointerType === "mouse") pick(n, "list"); });
      n.link.addEventListener("pointerleave", function () { if (pickedBy === "list") pick(null); });
    });

    // ----- When to draw -----
    var eye = null;
    if ("IntersectionObserver" in window) {
      eye = new IntersectionObserver(function (entries) {
        visible = entries[entries.length - 1].isIntersecting;
        if (visible) wake();
      });
      eye.observe(stage);
    } else visible = true;
    document.addEventListener("visibilitychange", wake, { signal: listening.signal });
    window.addEventListener("resize", function () { if (showing && size()) wake(); }, { signal: listening.signal });
    if (document.fonts) document.fonts.ready.then(function () { net.nodes.forEach(function (n) { n.wide = 0; }); wake(); });
    function motionChanged() {
      still = lessMotion.matches;
      pause.hidden = still; // nothing drifts, so there's nothing to pause
      if (still) grown = 1;
      wake();
    }
    if (lessMotion.addEventListener) lessMotion.addEventListener("change", motionChanged, { signal: listening.signal });
    motionChanged();

    function begin() {
      if (!showing || !ready || !size()) return;
      if (!turned) { turned = true; bestSide(); }
      wake();
    }
    arrange(net, function () { ready = true; begin(); });

    return {
      show: function (on) { showing = on; begin(); },
      stop: function () {
        showing = false;
        listening.abort();
        cancelAnimationFrame(frame);
        clearTimeout(scrolling);
        if (eye) eye.disconnect();
      }
    };
  };
})();
