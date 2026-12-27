// ASCII art, drawn live: the squirrel at its desk, the Rubik's cube on its monitor, and the
// little "decode" effect on the headings. The home page (motion.js), the 404 page and the
// contribution graph's ASCII view all use it.
//
// How it works: a scene is first painted as an ordinary picture on a tiny canvas, one
// pixel for each character cell. Then every pixel becomes a character: dark pixels get a
// light character like "." and bright ones a heavy one like "@" (the "ramp" below), in the
// pixel's own colour, brightened so it reads against black. So anything that can be
// painted, a photo, a 3D cube, a zoom, comes out as text.
//
// It runs only when asked (window.Ascii does nothing by itself) and works without GSAP,
// since the 404 page doesn't load it.
//
// The home page's cube is drawn by a second copy of this file, running as a worker: a script
// off to the side that can't hold up the page. A worker has no page, so anything here that
// it uses goes through "page" and makeCanvas below.

(function () {
  // Characters from emptiest to fullest. A space for black, "@" for the brightest.
  var RAMP = " .'`,:;-~=+*xoO#%@";
  var RL = RAMP.length;
  // Glyphs for noise and scrambling: denser and more "code" looking than the ramp.
  var NOISE = "01<>/\\|{}[]=+*#%$&?!;:";
  var FONT = '"IBM Plex Mono", ui-monospace, Menlo, Consolas, monospace';

  var page = typeof document !== "undefined"; // false in the worker
  var ME = (page && document.currentScript ? document.currentScript.src : "") || location.href;
  var SQUIRREL = new URL("squirrel.png", ME).href;

  function makeCanvas() {
    return page ? document.createElement("canvas") : new OffscreenCanvas(1, 1);
  }

  // Where things are in squirrel.png, as fractions of its width and height (0 to 1).
  // If the picture is swapped for one framed differently, these are what to adjust.
  var SPOT = {
    head: { x: 0.575, y: 0.27, rx: 0.25, ry: 0.25 },
    pawL: { x: 0.335, y: 0.635, rx: 0.085, ry: 0.055 },
    pawR: { x: 0.47, y: 0.685, rx: 0.095, ry: 0.055 },
    eyeL: { x: 0.44, y: 0.345, rx: 0.038, ry: 0.04 },
    eyeR: { x: 0.615, y: 0.345, rx: 0.04, ry: 0.042 },
    keys: { x: 0.38, y: 0.71, r: 0.17 },
    // The monitor behind, top left. Its picture is painted over and the cube goes on it.
    screen: { x0: 0.0, y0: 0.0, x1: 0.33, y1: 0.225 },
    cube: { x: 0.165, y: 0.112, size: 0.2 }
  };
  // A colour from the palette at the top of style.css, as [r, g, b], or null if it isn't one.
  function cssColour(name) {
    var hex = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    if (!/^#[0-9a-f]{6}$/i.test(hex)) return null;
    return [1, 3, 5].map(function (i) { return parseInt(hex.slice(i, i + 2), 16); });
  }
  // The worker is told its colours by the page (see cubeColours).
  var TINT = page ? cssColour("--ascii-tint") : null;
  if (page) window.addEventListener("colorscheme", function () { TINT = cssColour("--ascii-tint"); });

  var FUR = "#b4521c"; // the squirrel's face, for painting the eyelids shut

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  // A repeatable "random" number for a cell, so noise doesn't flicker unless asked to.
  function hash(x, y, n) {
    var h = (x * 374761393 + y * 668265263 + n * 1442695041) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  // A seeded random number generator (mulberry32), so a scramble can be replayed.
  function seeded(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---------- The grid: a canvas of character cells ----------
  // Each cell is sampled as a small patch of brightness (2 across, 3 down), not as one
  // number, and the character whose own shape best matches that patch is drawn. A cell
  // that's only bright at the top left gets a "'", a diagonal edge gets "/" or "\", a
  // bright bottom edge gets "_", a full cell gets "@". So outlines follow the picture,
  // which is what makes it read as a drawing instead of a blur of dots.
  var SX = 2, SY = 3;
  // The characters it may use: shapes, not words. Letters with tails (g, j, p, q, y) and
  // most others make the picture read like garbled text, so only the few that work as
  // pure shapes (corners, rounds, crosses) are in, with punctuation for edges and fills.
  var CHARSET = " .,:;'`\"^-_~=+*/\\|()[]{}!?ivxoOT7LJ#%@";
  var glyphCache = {};

  // How much ink each character puts in each part of its cell, measured by drawing it.
  // The answers for every possible patch are remembered, so matching costs almost nothing.
  function glyphTable(font, cw, ch) {
    var key = font + "|" + cw.toFixed(2) + "|" + ch;
    if (glyphCache[key]) return glyphCache[key];
    var W = Math.max(1, Math.round(cw)), H = Math.max(1, Math.round(ch));
    var c = makeCanvas();
    c.width = W;
    c.height = H;
    var x = c.getContext("2d", { willReadFrequently: true });
    x.font = font;
    x.textBaseline = "top";
    x.fillStyle = "#fff";
    var vecs = [], top = 0;
    for (var i = 0; i < CHARSET.length; i++) {
      x.clearRect(0, 0, W, H);
      x.fillText(CHARSET[i], 0, 0);
      var d = x.getImageData(0, 0, W, H).data;
      var v = new Float32Array(SX * SY), n = new Float32Array(SX * SY);
      for (var py = 0; py < H; py++) {
        var q = Math.min(SY - 1, (py / H * SY) | 0);
        for (var px = 0; px < W; px++) {
          var k = q * SX + Math.min(SX - 1, (px / W * SX) | 0);
          v[k] += d[(py * W + px) * 4 + 3] / 255;
          n[k]++;
        }
      }
      for (var j = 0; j < v.length; j++) {
        v[j] /= n[j] || 1;
        if (v[j] > top) top = v[j];
      }
      vecs.push(v);
    }
    // Scaled so the inkiest part of any character counts as full brightness.
    vecs.forEach(function (v) { for (var j = 0; j < v.length; j++) v[j] /= top || 1; });
    var table = new Int16Array(1 << (3 * SX * SY));
    table.fill(-1);
    glyphCache[key] = { vecs: vecs, table: table };
    return glyphCache[key];
  }

  // The character closest in shape to a patch (its parts given as 0..7).
  function nearest(t, q) {
    var key = 0;
    for (var k = 0; k < q.length; k++) key = (key << 3) | q[k];
    var hit = t.table[key];
    if (hit >= 0) return hit;
    var best = 0, bestD = Infinity;
    for (var i = 0; i < t.vecs.length; i++) {
      var v = t.vecs[i], dist = 0;
      for (var j = 0; j < q.length; j++) {
        var e = v[j] - q[j] / 7;
        dist += e * e;
      }
      if (dist < bestD) { bestD = dist; best = i; }
    }
    t.table[key] = best;
    return best;
  }

  // font(width, height) picks the character size for the canvas's size on screen.
  // measure() says how big the canvas looks on the page: { W, H, dpr }. The worker is told.
  function measured(canvas) {
    return { W: canvas.clientWidth, H: canvas.clientHeight, dpr: window.devicePixelRatio || 1 };
  }
  function Grid(canvas, font, maxDpr, measure) {
    var ctx = canvas.getContext("2d");
    var small = makeCanvas();
    var sctx = small.getContext("2d", { willReadFrequently: true });
    var g = { canvas: canvas, ctx: ctx, cols: 0, rows: 0, cw: 0, ch: 0, W: 0, H: 0, glyphs: null, maxDpr: maxDpr || 2 };

    g.resize = function () {
      var room = measure ? measure() : measured(canvas);
      var W = room.W, H = room.H;
      if (!W || !H) return false;
      var fs = typeof font === "function" ? font(W, H) : font;
      var dpr = Math.min(g.maxDpr, room.dpr);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.font = fs + "px " + FONT;
      ctx.font = g.font;
      ctx.textBaseline = "top";
      if (!page) ctx.textRendering = rendering;
      g.cw = ctx.measureText("M").width;
      g.ch = Math.round(fs * 1.22 * 100) / 100;
      g.cols = Math.ceil(W / g.cw);
      g.rows = Math.ceil(H / g.ch);
      g.W = W;
      g.H = H;
      small.width = g.cols * SX;
      small.height = g.rows * SY;
      g.glyphs = glyphTable(g.font, g.cw, g.ch);
      return true;
    };

    // Paints the scene at a few pixels per cell (the patch) and returns its pixels.
    // draw() works in ordinary screen pixels; the scale shrinks that down to the grid.
    g.sample = function (draw) {
      sctx.setTransform(1, 0, 0, 1, 0, 0);
      sctx.clearRect(0, 0, small.width, small.height);
      sctx.setTransform(SX / g.cw, 0, 0, SY / g.ch, 0, 0);
      sctx.imageSmoothingQuality = "high";
      draw(sctx, g.W, g.H);
      return sctx.getImageData(0, 0, small.width, small.height).data;
    };

    // Turns the pixels into characters. fx (all optional):
    //   t        time in seconds, for the background noise and the shimmer
    //   ambient  0..1, how strong the drifting noise is where the scene is empty
    //   shimmer  true: a few characters flicker, so a still picture still feels live
    //   boot     0..1, the picture resolving out of noise, top to bottom
    //   wipe     0..1, the picture clearing away top to bottom with a bright scan line
    //   bg       a colour to fill behind the characters (the part not wiped yet)
    var sub = new Float32Array(SX * SY);
    var q = new Int32Array(SX * SY);
    g.paint = function (data, fx) {
      fx = fx || {};
      var cols = g.cols, rows = g.rows, cw = g.cw, ch = g.ch;
      var sw = cols * SX;
      var t = fx.t || 0;
      var tick = Math.floor(t * 12);
      var amb = fx.ambient || 0;
      var boot = fx.boot == null ? 1 : fx.boot;
      var wipeRow = fx.wipe == null ? -1 : fx.wipe * (rows + 10) - 4;
      var glyphs = g.glyphs;

      // Neighbours in the same colour are drawn as one piece of text. The font is monospace,
      // so they land exactly where they would one at a time, with far fewer calls to draw.
      var last = -1, run = "", runX = 0, runY = 0, runEnd = -1;
      function flush() {
        if (run) ctx.fillText(run, runX * cw, runY * ch);
        run = "";
      }

      ctx.clearRect(0, 0, g.W, g.H);
      if (fx.bg) {
        var from = Math.max(0, Math.floor(wipeRow));
        ctx.fillStyle = fx.bg;
        ctx.fillRect(0, from * ch, g.W, g.H - from * ch);
      }

      for (var y = 0; y < rows; y++) {
        if (y < wipeRow - 3) continue; // already wiped: the page shows through
        for (var x = 0; x < cols; x++) {
          // The background noise for this cell, where the scene is empty.
          var n = 0;
          if (amb) {
            var v = Math.sin(x * 0.11 + t * 0.7 + Math.sin(y * 0.17 - t * 0.45) * 2.2)
              + Math.sin(y * 0.23 + t * 0.35 + Math.sin(x * 0.05 + t * 0.2) * 1.7);
            n = clamp((v + 2) / 4, 0, 1);
            n = n * n * n * amb;
          }

          // The patch: brightness of each part, and the cell's overall colour.
          var sr = 0, sg = 0, sb = 0, sl = 0, top = 0, low = 1;
          for (var qy = 0; qy < SY; qy++) {
            for (var qx = 0; qx < SX; qx++) {
              var i = ((y * SY + qy) * sw + x * SX + qx) * 4;
              var a = data[i + 3] / 255;
              var r = data[i] * a, gr = data[i + 1] * a, b = data[i + 2] * a;
              if (n && a < 1) {
                var na = n * (1 - a);
                r += 68 * na; gr += 204 * na; b += 118 * na;
              }
              var l = (0.2126 * r + 0.7152 * gr + 0.0722 * b) / 255;
              sub[qy * SX + qx] = l;
              sr += r; sg += gr; sb += b; sl += l;
              if (l > top) top = l;
              if (l < low) low = l;
            }
          }
          var cells = SX * SY;
          var lum = sl / cells;

          var chr, R, G, B;
          var edge = -1;
          if (y < wipeRow) {
            edge = 1; // the scan line: bright code glyphs right where it is
          } else if (boot < 1) {
            var th = (y / rows) * 0.62 + hash(x, y, 7) * 0.38;
            if (boot < th) edge = th - boot < 0.05 ? 1 : 0;
          }

          if (edge === 1) {
            chr = NOISE[(hash(x, y, tick) * NOISE.length) | 0];
            R = 170; G = 255; B = 200;
          } else if (edge === 0) {
            if (hash(x, y, tick >> 1) > 0.42) continue;
            chr = NOISE[(hash(x, y, tick + 3) * NOISE.length) | 0];
            R = 22; G = 92; B = 52;
          } else {
            if (top < 0.04) continue;
            if (top > 0.12 && (top - low) / top > 0.55) {
              // A real edge runs through this cell: pick the character shaped like it.
              // The patch is stretched so the edge is crisp (the brightest part keeps
              // its brightness and the rest fall away from it).
              var peak = Math.pow(top, 0.8);
              for (var k = 0; k < cells; k++) {
                var s = sub[k] / top;
                q[k] = Math.min(7, Math.round(peak * s * s * 7));
              }
              chr = CHARSET[nearest(glyphs, q)];
            } else {
              // Smooth shading: the brightness ramp, light characters for dim, heavy
              // ones for bright.
              var level = Math.pow(lum, 0.6);
              var idx = Math.min(RL - 1, (level * RL) | 0);
              if (fx.shimmer && hash(x, y, tick) > 0.985) idx = clamp(idx + (hash(y, x, tick) > 0.5 ? 2 : -2), 1, RL - 1);
              chr = RAMP[idx];
            }
            if (chr === " ") continue;
            // Brighten the colour so thin characters on black still carry it.
            var kk = (0.58 + 0.42 * Math.pow(lum, 0.45)) * 255;
            var m = Math.max(sr, sg, sb, 1);
            R = sr * kk / m; G = sg * kk / m; B = sb * kk / m;
          }

          // The site's palette is green, gold and red, so blue never gets to lead: a blue or
          // teal part of the picture comes out green, and white and orange stay as they are.
          if (TINT) {
            var shine = Math.max(R, G, B) / 255;
            R = TINT[0] * shine; G = TINT[1] * shine; B = TINT[2] * shine;
          } else {
            B = Math.min(B, Math.max(Math.min(R, G), G * 0.45));
          }

          // Colours are rounded to 16 steps a channel (still smooth to the eye, in characters
          // this small), so more neighbours share one and the runs are longer.
          R = R > 255 ? 255 : R; G = G > 255 ? 255 : G; B = B > 255 ? 255 : B;
          var key = ((R >> 4) << 8) | ((G >> 4) << 4) | (B >> 4);
          if (key !== last || x !== runEnd || y !== runY) {
            flush();
            runX = x;
            runY = y;
            if (key !== last) {
              last = key;
              ctx.fillStyle = "rgb(" + ((R >> 4) * 16 + 8) + "," + ((G >> 4) * 16 + 8) + "," + ((B >> 4) * 16 + 8) + ")";
            }
          }
          run += chr;
          runEnd = x + 1;
        }
      }
      flush();

      if (g.bloom) glow();
    };

    // Bloom: a soft glow round the characters, like light from a CRT screen. The frame
    // is copied small, then laid back over itself blurred and added on. Working small
    // keeps it cheap. Browsers that can't blur a canvas skip it.
    var bloomCanvas = makeCanvas();
    var bctx = bloomCanvas.getContext("2d");
    var canBlur = (function () {
      var probe = makeCanvas().getContext("2d");
      probe.filter = "blur(2px)";
      return probe.filter === "blur(2px)";
    })();
    g.bloom = 0; // 0 is off; around 0.5 is a gentle glow
    function glow() {
      if (!canBlur || !canvas.width) return;
      var bw = Math.max(1, Math.round(canvas.width / 4)), bh = Math.max(1, Math.round(canvas.height / 4));
      if (bloomCanvas.width !== bw || bloomCanvas.height !== bh) {
        bloomCanvas.width = bw;
        bloomCanvas.height = bh;
      }
      bctx.clearRect(0, 0, bw, bh);
      bctx.drawImage(canvas, 0, 0, bw, bh);
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = g.bloom;
      ctx.filter = "blur(3px)";
      ctx.drawImage(bloomCanvas, 0, 0, canvas.width, canvas.height);
      ctx.restore();
    }

    g.resize();
    return g;
  }

  // ---------- The Rubik's cube, painted on a 2D canvas ----------
  // 26 pieces of black plastic with a sticker on every side that faces out, like the
  // real thing. Directions use CSS's axes: x to the right, y DOWN, z towards you.
  // The sticker colours are the cube's usual six, made brighter than paint: in ASCII a
  // dark colour comes out as thin, sparse characters, and the cube has to read.
  var SIDES = [
    { n: [0, 0, 1], colour: [40, 225, 120] },  // green, the front
    { n: [0, 0, -1], colour: [70, 150, 255] }, // blue
    { n: [1, 0, 0], colour: [255, 70, 95] },   // red
    { n: [-1, 0, 0], colour: [255, 150, 40] }, // orange
    { n: [0, -1, 0], colour: [235, 235, 235] },// white, the top
    { n: [0, 1, 0], colour: [255, 228, 60] }   // yellow
  ];

  function rot(axis, deg) {
    var r = deg * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
    if (axis === 0) return [1, 0, 0, 0, c, -s, 0, s, c];
    if (axis === 1) return [c, 0, s, 0, 1, 0, -s, 0, c];
    return [c, -s, 0, s, c, 0, 0, 0, 1];
  }
  function mul(a, b) {
    var m = [];
    for (var i = 0; i < 3; i++) {
      for (var j = 0; j < 3; j++) {
        m.push(a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]);
      }
    }
    return m;
  }
  function apply(m, v) {
    return [
      m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
      m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
      m[6] * v[0] + m[7] * v[1] + m[8] * v[2]
    ];
  }
  var round = function (list) { return list.map(Math.round); };
  var I = rot(0, 0);

  // A light above, to the left and in front.
  var LIGHT = (function (v) {
    var len = Math.hypot(v[0], v[1], v[2]);
    return v.map(function (n) { return n / len; });
  })([-0.35, -0.55, 0.76]);

  function Cube() {
    var pieces = [];
    for (var x = -1; x <= 1; x++) {
      for (var y = -1; y <= 1; y++) {
        for (var z = -1; z <= 1; z++) {
          if (!x && !y && !z) continue;
          var p = [x, y, z];
          var faces = SIDES.filter(function (s) { return s.n[0] * p[0] + s.n[1] * p[1] + s.n[2] * p[2] === 1; });
          pieces.push({ p: p, R: I, faces: faces });
        }
      }
    }

    var cube = { rx: -28, ry: -38, turning: null, angle: 0 };

    // Makes a quarter turn of one outer layer for good.
    cube.bake = function (move) {
      var R = rot(move.axis, 90 * move.dir);
      pieces.forEach(function (pc) {
        if (pc.p[move.axis] !== move.layer) return;
        pc.R = round(mul(R, pc.R));
        pc.p = round(apply(R, pc.p));
      });
      cube.turning = null;
      cube.angle = 0;
    };

    // A random scramble of real turns, never the same axis twice running.
    cube.scramble = function (count, rand) {
      var moves = [];
      for (var i = 0, last = -1; i < count; i++) {
        var axis;
        do { axis = Math.floor(rand() * 3); } while (axis === last);
        last = axis;
        moves.push({ axis: axis, layer: rand() < 0.5 ? -1 : 1, dir: rand() < 0.5 ? -1 : 1 });
      }
      moves.forEach(cube.bake);
      // The solve: the same turns backwards, each the other way round.
      return moves.slice().reverse().map(function (m) {
        return { axis: m.axis, layer: m.layer, dir: -m.dir };
      });
    };

    // Paints the cube centred at cx, cy, size wide (in the canvas's current units).
    cube.draw = function (ctx, cx, cy, size) {
      var u = size / 3.3;
      var S = mul(rot(0, cube.rx), rot(1, cube.ry));
      var T = cube.turning ? rot(cube.turning.axis, cube.angle) : I;
      var F = 9; // perspective: how far away the eye is, in pieces
      var quads = [];

      pieces.forEach(function (pc) {
        var moving = cube.turning && pc.p[cube.turning.axis] === cube.turning.layer;
        var M = mul(S, moving ? mul(T, pc.R) : pc.R);
        var pos = apply(S, moving ? apply(T, pc.p) : pc.p);
        pc.faces.forEach(function (side) {
          var nv = apply(M, side.n);
          if (nv[2] < 0.02) return; // facing away
          // Two directions across the face, to find its corners.
          var a = side.n[0] ? [0, 1, 0] : [1, 0, 0];
          var b = [side.n[1] * a[2] - side.n[2] * a[1], side.n[2] * a[0] - side.n[0] * a[2], side.n[0] * a[1] - side.n[1] * a[0]];
          var c = apply(M, [side.n[0] * 0.5, side.n[1] * 0.5, side.n[2] * 0.5]);
          var A = apply(M, a), B = apply(M, b);
          var centre = [pos[0] + c[0], pos[1] + c[1], pos[2] + c[2]];
          var light = 0.62 + 0.38 * Math.max(0, nv[0] * LIGHT[0] + nv[1] * LIGHT[1] + nv[2] * LIGHT[2]);
          quads.push({ c: centre, A: A, B: B, z: centre[2], light: light, colour: side.colour });
        });
      });

      quads.sort(function (p, q) { return p.z - q.z; });

      function corner(q, s, t) {
        var x = q.c[0] + q.A[0] * s + q.B[0] * t;
        var y = q.c[1] + q.A[1] * s + q.B[1] * t;
        var z = q.c[2] + q.A[2] * s + q.B[2] * t;
        var k = F / (F - z);
        return [cx + x * k * u, cy + y * k * u];
      }
      function fill(q, h, style) {
        var p0 = corner(q, -h, -h), p1 = corner(q, h, -h), p2 = corner(q, h, h), p3 = corner(q, -h, h);
        ctx.fillStyle = style;
        ctx.beginPath();
        ctx.moveTo(p0[0], p0[1]);
        ctx.lineTo(p1[0], p1[1]);
        ctx.lineTo(p2[0], p2[1]);
        ctx.lineTo(p3[0], p3[1]);
        ctx.closePath();
        ctx.fill();
      }

      function rgb(c, f) {
        return "rgb(" + Math.round(Math.min(255, c[0] * f)) + "," + Math.round(Math.min(255, c[1] * f)) + "," + Math.round(Math.min(255, c[2] * f)) + ")";
      }
      quads.forEach(function (q) {
        var l = q.light;
        fill(q, 0.5, rgb([14, 14, 16], l));
        // The sticker has a sheen: brighter at the top left, where the light comes from,
        // so up close it still has some shading to turn into characters.
        var a = corner(q, -0.41, -0.41), b = corner(q, 0.41, 0.41);
        var sheen = ctx.createLinearGradient(a[0], a[1], b[0], b[1]);
        sheen.addColorStop(0, rgb(q.colour, l * 1.35 + 0.1));
        sheen.addColorStop(0.45, rgb(q.colour, l));
        sheen.addColorStop(1, rgb(q.colour, l * 0.62));
        fill(q, 0.41, sheen);
      });
    };

    return cube;
  }

  // ---------- The squirrel ----------
  // The picture is one still, so its life is faked: the head and paws are cut out with
  // soft edges and nudged on each keystroke, the eyes blink, and the keyboard glows.
  var squirrelPromise = null;
  function loadSquirrel() {
    if (squirrelPromise) return squirrelPromise;
    squirrelPromise = new Promise(function (resolve, reject) {
      var img = new Image();
      img.decoding = "async";
      img.onload = function () {
        try { resolve(buildSquirrel(img)); } catch (e) { reject(e); }
      };
      img.onerror = reject;
      img.src = SQUIRREL;
    });
    return squirrelPromise;
  }

  function buildSquirrel(img) {
    var SIZE = 512;

    // First, a cleaned-up copy: the picture is dark and soft, so its brightness is
    // stretched (the darkest few percent go black, the brightest few go full) along an
    // S-curve, and its colours made a little richer. That sinks the dim room behind and
    // makes the squirrel stand out once it's turned into characters.
    var src = makeCanvas();
    src.width = src.height = SIZE;
    var sx = src.getContext("2d", { willReadFrequently: true });
    sx.imageSmoothingQuality = "high";
    sx.drawImage(img, 0, 0, SIZE, SIZE);
    var px = sx.getImageData(0, 0, SIZE, SIZE); // throws if the picture can't be read (file://)
    var d = px.data;
    var hist = new Uint32Array(256);
    for (var i = 0; i < d.length; i += 4) hist[Math.round(0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2])]++;
    function percentile(q) {
      var want = q * (d.length / 4), sum = 0;
      for (var v = 0; v < 256; v++) { sum += hist[v]; if (sum >= want) return v; }
      return 255;
    }
    var lo = percentile(0.3), hi = percentile(0.985);
    for (i = 0; i < d.length; i += 4) {
      var r = d[i], g = d[i + 1], b = d[i + 2];
      var l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      var n = clamp((l - lo) / Math.max(1, hi - lo), 0, 1);
      n = n * n * (3 - 2 * n);
      var k = (n * 255) / Math.max(l, 1);
      var grey = l * k;
      // Richer colour: push each channel away from grey.
      d[i] = clamp(grey + (r * k - grey) * 1.35, 0, 255);
      d[i + 1] = clamp(grey + (g * k - grey) * 1.35, 0, 255);
      d[i + 2] = clamp(grey + (b * k - grey) * 1.35, 0, 255);
    }
    sx.putImageData(px, 0, 0);

    // Then sharpened (an "unsharp mask"): a blurred copy is subtracted from the picture,
    // which deepens every edge. The picture is small and soft, and the characters are
    // chosen by the edges they find, so this is what gives the outlines their crispness.
    // (Browsers that can't blur a canvas just skip this; it's only a nicety.)
    var soft = makeCanvas();
    soft.width = soft.height = SIZE;
    var fx = soft.getContext("2d", { willReadFrequently: true });
    fx.filter = "blur(5px)";
    fx.drawImage(src, 0, 0);
    if (fx.filter && fx.filter !== "none") {
      var blur = fx.getImageData(0, 0, SIZE, SIZE).data;
      var sharp = sx.getImageData(0, 0, SIZE, SIZE);
      var sd = sharp.data;
      for (i = 0; i < sd.length; i += 4) {
        sd[i] = clamp(sd[i] + (sd[i] - blur[i]) * 1.1, 0, 255);
        sd[i + 1] = clamp(sd[i + 1] + (sd[i + 1] - blur[i + 1]) * 1.1, 0, 255);
        sd[i + 2] = clamp(sd[i + 2] + (sd[i + 2] - blur[i + 2]) * 1.1, 0, 255);
      }
      sx.putImageData(sharp, 0, 0);
    }

    function layer() {
      var c = makeCanvas();
      c.width = c.height = SIZE;
      var x = c.getContext("2d");
      x.drawImage(src, 0, 0);
      return { c: c, x: x };
    }

    // The whole picture, fading out at its edges into the background noise.
    var base = layer();
    base.x.globalCompositeOperation = "destination-in";
    [[0, 0, SIZE, 0], [0, 0, 0, SIZE]].forEach(function (d) {
      var gr = base.x.createLinearGradient(d[0], d[1], d[2], d[3]);
      gr.addColorStop(0, "rgba(0,0,0,0)");
      gr.addColorStop(0.07, "#000");
      gr.addColorStop(0.93, "#000");
      gr.addColorStop(1, "rgba(0,0,0,0)");
      base.x.fillStyle = gr;
      base.x.fillRect(0, 0, SIZE, SIZE);
    });

    // A soft-edged cut-out of one part of the picture.
    function cut(spot) {
      var l = layer();
      l.x.globalCompositeOperation = "destination-in";
      l.x.save();
      l.x.translate(spot.x * SIZE, spot.y * SIZE);
      l.x.scale(spot.rx * SIZE, spot.ry * SIZE);
      var gr = l.x.createRadialGradient(0, 0, 0, 0, 0, 1);
      gr.addColorStop(0, "#000");
      gr.addColorStop(0.7, "#000");
      gr.addColorStop(1, "rgba(0,0,0,0)");
      l.x.fillStyle = gr;
      l.x.fillRect(-1, -1, 2, 2);
      l.x.restore();
      return l.c;
    }

    return { base: base.c, head: cut(SPOT.head), pawL: cut(SPOT.pawL), pawR: cut(SPOT.pawR) };
  }

  // ---------- The scene: squirrel, desk, monitor, cube ----------
  // state (all optional):
  //   cam    { x, y, z }: the point of the picture at the middle of the screen, and the zoom
  //   pawL, pawR   0..1, how far each paw is pressed down
  //   bob    the head's nod (a fraction of the picture's height, + is down)
  //   blink  0..1, the eyes closing
  //   glow   0..1, the keyboard's light
  //   fit    "contain" (default) fits the whole picture in; a number scales that
  function drawScene(ctx, W, H, sq, cube, state) {
    var cam = state.cam || { x: 0.5, y: 0.5, z: 1 };
    var s0 = Math.min(W, H) * (state.fit || 1);
    var S = s0 * cam.z;
    ctx.save();
    ctx.translate(W / 2 - cam.x * S, H / 2 - cam.y * S);
    ctx.scale(S, S);

    if (sq) {
      ctx.drawImage(sq.base, 0, 0, 1, 1);
      var bob = state.bob || 0;
      if (bob) ctx.drawImage(sq.head, 0, bob, 1, 1);
      if (state.pawL) ctx.drawImage(sq.pawL, -0.004 * state.pawL, 0.012 * state.pawL, 1, 1);
      if (state.pawR) ctx.drawImage(sq.pawR, 0.004 * state.pawR, 0.012 * state.pawR, 1, 1);

      if (state.blink) {
        ctx.fillStyle = FUR;
        ctx.globalAlpha = clamp(state.blink, 0, 1);
        [SPOT.eyeL, SPOT.eyeR].forEach(function (e) {
          ctx.beginPath();
          ctx.ellipse(e.x, e.y + bob, e.rx, e.ry, 0, 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.globalAlpha = 1;
      }

      if (state.glow) {
        var k = SPOT.keys;
        var gr = ctx.createRadialGradient(k.x, k.y, 0, k.x, k.y, k.r);
        gr.addColorStop(0, "rgba(90,255,140," + (0.55 * state.glow).toFixed(3) + ")");
        gr.addColorStop(1, "rgba(90,255,140,0)");
        ctx.globalCompositeOperation = "lighter";
        ctx.fillStyle = gr;
        ctx.fillRect(k.x - k.r, k.y - k.r, k.r * 2, k.r * 2);
        ctx.globalCompositeOperation = "source-over";
      }
    }

    // The monitor: its old picture painted over with a dim screen, then the cube on it.
    var sc = SPOT.screen;
    var mx = (sc.x0 + sc.x1) / 2, my = (sc.y0 + sc.y1) / 2;
    var glow = ctx.createRadialGradient(mx, my, 0, mx, my, (sc.x1 - sc.x0) * 0.62);
    glow.addColorStop(0, "#103a36");
    glow.addColorStop(1, "#061614");
    ctx.fillStyle = glow;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(sc.x0 + 0.01, sc.y0, sc.x1 - sc.x0 - 0.02, sc.y1 - sc.y0 - 0.01, 0.01);
    else ctx.rect(sc.x0 + 0.01, sc.y0, sc.x1 - sc.x0 - 0.02, sc.y1 - sc.y0 - 0.01);
    ctx.fill();
    if (cube) cube.draw(ctx, SPOT.cube.x, SPOT.cube.y, SPOT.cube.size);

    ctx.restore();
  }

  // How far to zoom (cam.z) so the cube's green centre sticker covers a W x H screen.
  function coverZoom(W, H, fit) {
    var sticker = SPOT.cube.size / 3.3 * 0.82 * (9 / 7.5);
    return Math.max(W, H) * 1.25 / (Math.min(W, H) * (fit || 1) * sticker);
  }

  // ---------- Decoding text ----------
  // The text resolves from scrambled glyphs, left to right. Each letter keeps its own
  // place (the glyph is drawn over it, style.css ".glyph"), so nothing shifts. Screen
  // readers get the real text throughout.
  function decode(el, duration) {
    if (!el || el.dataset.decoding) return;
    var text = el.textContent;
    el.dataset.decoding = "1";
    var hadLabel = el.hasAttribute("aria-label");
    if (!hadLabel) el.setAttribute("aria-label", text);
    var original = Array.prototype.slice.call(el.childNodes);
    var frag = document.createDocumentFragment();
    var spans = text.split("").map(function (c) {
      var s = document.createElement("span");
      s.textContent = c;
      s.setAttribute("aria-hidden", "true");
      if (c.trim()) s.className = "glyph is-scrambled";
      frag.appendChild(s);
      return s;
    });
    el.textContent = "";
    el.appendChild(frag);

    var ms = (duration || 0.9) * 1000;
    var start = performance.now();
    var lastTick = -1;
    (function step(now) {
      var p = clamp((now - start) / ms, 0, 1);
      var tick = Math.floor((now - start) / 45);
      var refresh = tick !== lastTick;
      lastTick = tick;
      spans.forEach(function (s, i) {
        if (!s.className) return;
        // Each letter settles a little after the one before it.
        var at = (i / spans.length) * 0.7 + hash(i, 3, 9) * 0.25;
        if (p >= at) {
          s.className = "glyph";
        } else if (refresh) {
          s.dataset.g = NOISE[(hash(i, tick, 5) * NOISE.length) | 0];
        }
      });
      if (p < 1) {
        requestAnimationFrame(step);
      } else {
        el.textContent = "";
        original.forEach(function (n) { el.appendChild(n); });
        if (!hadLabel) el.removeAttribute("aria-label");
        delete el.dataset.decoding;
      }
    })(start);
  }

  // ---------- The hero's GitHub cube ----------
  // A slowly turning cube whose six faces are my real contribution graph: every day of
  // the year is one square, in the graph's greens, wrapped around the faces in order. It's
  // drawn in ASCII and sits faintly behind the hero (style.css, ".hero-cube"). No GitHub
  // logo: GitHub doesn't allow its logo to be altered or combined with other designs.
  //
  // levels: one number per day, 0 (no contributions) to 4 (busiest).
  // Less motion: one still frame.
  //
  // This part draws it, on the page or in the worker. go(true) turns it and go(false) holds
  // it still; it carries on from the angle it stopped at.
  function cubeDrawing(canvas, levels, colours, measure) {
    var N = Math.max(4, Math.ceil(Math.sqrt(levels.length / 6))); // squares along each edge
    var faces = SIDES.map(function (side, f) {
      var a = side.n[0] ? [0, 1, 0] : [1, 0, 0];
      var b = [side.n[1] * a[2] - side.n[2] * a[1], side.n[2] * a[0] - side.n[0] * a[2], side.n[0] * a[1] - side.n[1] * a[0]];
      return { n: side.n, a: a, b: b, cells: levels.slice(f * N * N, (f + 1) * N * N) };
    });
    var grid = Grid(canvas, function (W) { return 7; }, 2, measure);
    grid.bloom = 0.55;
    var angle = { rx: -24, ry: 30 };
    var timer = 0, last = 0, turned = 0; // turned: how long it has been turning, in seconds

    function rgb(c, f) {
      return "rgb(" + Math.round(c[0] * f) + "," + Math.round(c[1] * f) + "," + Math.round(c[2] * f) + ")";
    }

    function draw(ctx, W, H) {
      var phone = W < 900;
      // Computers: to the right of the text. Phones: in the space under the buttons,
      // so it never sits behind words.
      // It has its own box under the text now, so it's centred in it and fills it.
      var size = Math.min(W * (phone ? 0.92 : 0.6), H * 1.0);
      var cx = W * 0.5, cy = H * 0.5;
      var u = size / 1.8; // half the cube is 0.5, so this keeps it inside "size"
      var S = mul(rot(0, angle.rx), rot(1, angle.ry));
      var F = 4.5;
      function point(v) {
        var p = apply(S, v);
        var k = F / (F - p[2]);
        return [cx + p[0] * k * u, cy + p[1] * k * u];
      }
      faces.forEach(function (face) {
        var nv = apply(S, face.n);
        if (nv[2] <= 0.02) return; // facing away (a cube needs no other sorting)
        var light = 0.55 + 0.45 * Math.max(0, nv[0] * LIGHT[0] + nv[1] * LIGHT[1] + nv[2] * LIGHT[2]);
        var c = [face.n[0] * 0.5, face.n[1] * 0.5, face.n[2] * 0.5];
        function at(s, t) {
          return point([c[0] + face.a[0] * s + face.b[0] * t, c[1] + face.a[1] * s + face.b[1] * t, c[2] + face.a[2] * s + face.b[2] * t]);
        }
        // The face itself, a little lighter than the page, so the cube has a body.
        var q0 = at(-0.5, -0.5), q1 = at(0.5, -0.5), q2 = at(0.5, 0.5), q3 = at(-0.5, 0.5);
        ctx.fillStyle = rgb([82, 82, 80], light);
        ctx.beginPath();
        ctx.moveTo(q0[0], q0[1]);
        ctx.lineTo(q1[0], q1[1]);
        ctx.lineTo(q2[0], q2[1]);
        ctx.lineTo(q3[0], q3[1]);
        ctx.closePath();
        ctx.fill();
        for (var j = 0; j < N; j++) {
          for (var i = 0; i < N; i++) {
            var lv = face.cells[j * N + i];
            if (lv == null) continue;
            var s0 = -0.5 + (i + 0.1) / N, s1 = -0.5 + (i + 0.9) / N;
            var t0 = -0.5 + (j + 0.1) / N, t1 = -0.5 + (j + 0.9) / N;
            var p0 = at(s0, t0), p1 = at(s1, t0), p2 = at(s1, t1), p3 = at(s0, t1);
            ctx.fillStyle = rgb(colours.days[lv] || colours.days[0], light);
            ctx.beginPath();
            ctx.moveTo(p0[0], p0[1]);
            ctx.lineTo(p1[0], p1[1]);
            ctx.lineTo(p2[0], p2[1]);
            ctx.lineTo(p3[0], p3[1]);
            ctx.closePath();
            ctx.fill();
          }
        }
      });
    }

    function paint(shimmer) {
      grid.paint(grid.sample(draw), { t: turned, shimmer: shimmer });
    }

    // 20 frames a second: plenty for a slow turn, and light on the battery.
    var EVERY = 50;
    function frame() {
      var now = performance.now();
      turned += Math.min(now - last, 200) / 1000;
      last = now;
      angle.ry = 30 + turned * 14;
      angle.rx = -24 + Math.sin(turned * 0.35) * 10;
      timer = setTimeout(frame, EVERY);
      paint(true);
    }

    paint(false);
    return {
      go: function (on) {
        if (on === !!timer) return;
        clearTimeout(timer);
        timer = 0;
        if (on) { last = performance.now(); timer = setTimeout(frame, EVERY); }
      },
      stop: function () { clearTimeout(timer); },
      resize: function () { if (grid.resize()) paint(false); },
      recolour: function (c) { TINT = c.tint; colours = c; paint(false); }
    };
  }

  // The graph's colours (style.css, --day-), brightened for ASCII: quiet days are a dim grey
  // so the cube still reads as a solid shape, and busy days glow.
  var SHINE = [150, 190, 225, 250, 255]; // how bright each level's strongest channel is
  function cubeColours() {
    return {
      tint: cssColour("--ascii-tint"),
      days: SHINE.map(function (most, level) {
        var c = cssColour("--day-" + level) || [27, 165, 75];
        return c.map(function (v) { return v * most / Math.max.apply(null, c); });
      })
    };
  }

  // Puts the cube on the page. A worker draws it if this browser can do that, so the page
  // never waits for it. If not, the page draws it itself. Either way it only turns while it
  // can be seen and the page isn't being scrolled. Returns { stop } to end it.
  function heroCube(canvas, levels) {
    var still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var drawing = null, onScreen = true, scrolling = 0, stopped = false;
    var listening = new AbortController(), eye = null;

    function update() {
      if (drawing) drawing.go(!still && onScreen && !scrolling && !document.hidden);
    }
    cubeWorker(canvas, levels).catch(function () {
      return stopped ? null : cubeDrawing(canvas, levels, cubeColours());
    }).then(function (made) {
      if (stopped) { if (made) made.stop(); return; }
      drawing = made;
      update();
    });

    window.addEventListener("resize", function () { if (drawing) drawing.resize(); }, { signal: listening.signal });
    window.addEventListener("colorscheme", function () { if (drawing) drawing.recolour(cubeColours()); }, { signal: listening.signal });
    document.addEventListener("visibilitychange", update, { signal: listening.signal });
    window.addEventListener("scroll", function () {
      clearTimeout(scrolling);
      scrolling = setTimeout(function () { scrolling = 0; update(); }, 150);
      update();
    }, { passive: true, signal: listening.signal });
    if ("IntersectionObserver" in window) {
      eye = new IntersectionObserver(function (entries) {
        onScreen = entries[entries.length - 1].isIntersecting;
        update();
      });
      eye.observe(canvas);
    }
    return {
      stop: function () {
        stopped = true;
        listening.abort();
        clearTimeout(scrolling);
        if (eye) eye.disconnect();
        if (drawing) drawing.stop();
        drawing = null;
      }
    };
  }

  // A canvas on the page draws its letters the way style.css says (on a Mac, thin). A worker's
  // canvas can't see that, and its letters can come out fatter and brighter. So both sides draw
  // the same few letters and add up the ink. The worker tries each way it knows, and only gets
  // the job if one of them matches. (On Safari none do, so there the page draws.)
  var RENDERINGS = ["auto", "geometricPrecision"];
  var rendering = "auto"; // the one that matched, in the worker
  function ink(canvas, how) {
    canvas.width = 120;
    canvas.height = 10;
    var ctx = canvas.getContext("2d");
    ctx.font = "7px " + FONT;
    ctx.textBaseline = "top";
    if (how) ctx.textRendering = how;
    ctx.fillText("+*x=~#%@o+*x=~#%@o", 0, 0);
    var pixels = ctx.getImageData(0, 0, 120, 10).data, sum = 0;
    for (var i = 3; i < pixels.length; i += 4) sum += pixels[i];
    return sum;
  }
  function pageInk() {
    return document.fonts.load("7px " + FONT).then(function () {
      var test = makeCanvas();
      document.body.appendChild(test); // it only follows the page's styles while it's in it
      var sum = ink(test);
      test.remove();
      return sum;
    });
  }

  // Starts the worker and hands it the canvas. The canvas can't be taken back, so it's only
  // handed over once the worker says it's ready. Fails if it can't be done here, or takes
  // too long; then the canvas is still free for the page to draw on.
  function cubeWorker(canvas, levels) {
    return new Promise(function (done, fail) {
      if (!window.Worker || !window.OffscreenCanvas || !canvas.transferControlToOffscreen) throw new Error("no canvas in workers");
      var worker = new Worker(ME);
      var giveUp = function () { worker.terminate(); fail(new Error("the cube's worker didn't start")); };
      var late = setTimeout(giveUp, 3000);
      worker.onerror = function () { clearTimeout(late); giveUp(); };
      worker.onmessage = function (e) {
        clearTimeout(late);
        worker.onmessage = null;
        pageInk().then(function (sum) {
          var match = RENDERINGS.filter(function (how) { return Math.abs(e.data.ink[how] - sum) <= sum * 0.03; })[0];
          if (match) handOver(match); else giveUp();
        }).catch(giveUp);
      };
      function handOver(how) {
        worker.onerror = null;
        var mine = canvas.transferControlToOffscreen();
        worker.postMessage({ canvas: mine, rendering: how, levels: levels, colours: cubeColours(), room: measured(canvas) }, [mine]);
        done({
          go: function (on) { worker.postMessage({ go: on }); },
          stop: function () { worker.terminate(); },
          resize: function () { worker.postMessage({ room: measured(canvas) }); },
          recolour: function (c) { worker.postMessage({ colours: c }); }
        });
      }
    });
  }

  // The worker's side. It fetches the font for itself, since the page's fonts don't reach it.
  function beWorker() {
    var drawing = null, room = null;
    self.onmessage = function (e) {
      var said = e.data;
      if (said.room) room = said.room;
      if (said.canvas) {
        TINT = said.colours.tint;
        rendering = said.rendering;
        drawing = cubeDrawing(said.canvas, said.levels, said.colours, function () { return room; });
      } else if (said.colours) drawing.recolour(said.colours);
      else if (said.room) drawing.resize();
      else drawing.go(said.go);
    };
    var canDraw = false;
    try { canDraw = !!makeCanvas().getContext("2d") && !!self.fonts; } catch (e) { /* it can't */ }
    if (!canDraw) throw new Error("no text on a canvas in this worker");
    var font = new FontFace("IBM Plex Mono", "url(" + new URL("plex-mono.woff2", ME).href + ")");
    self.fonts.add(font);
    font.load().then(function () {
      var sums = {};
      RENDERINGS.forEach(function (how) { sums[how] = ink(makeCanvas(), how); });
      self.postMessage({ ink: sums });
    });
  }

  // ---------- The 404 page ----------
  // The squirrel keeps typing at the cube, and every burst of typing turns a layer the
  // wrong way: it never gets solved, much like the page you were looking for. Between
  // tries it stops and stares (and blinks). Less motion: one still frame.
  function play404(canvas) {
    var still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var cube = Cube();
    cube.scramble(24, Math.random);
    var grid = null;
    var sq = null;
    var start = 0;
    var turn = null;     // { move, from } while a layer is turning
    var nextTry = 1.6;   // when the next burst of typing starts
    var keys = [];       // keystroke times
    var lastFrame = 0;

    function scene(t) {
      var pL = 0, pR = 0;
      for (var i = keys.length - 1; i >= 0; i--) {
        var d = t - keys[i];
        if (d < 0) continue;
        var p = Math.exp(-d / 0.07);
        if (i % 2) pR = Math.max(pR, p); else pL = Math.max(pL, p);
        if (d > 0.5) break;
      }
      var bl = (t % 3.7) < 0.16 ? Math.sin((t % 3.7) / 0.16 * Math.PI) : 0;
      cube.rx = -26 + Math.sin(t * 0.7) * 6;
      cube.ry = -36 + Math.sin(t * 0.5) * 12;
      return {
        fit: 1,
        pawL: pL, pawR: pR,
        bob: (pL + pR) * 0.0035,
        blink: still ? 0 : bl,
        glow: 0.25 + 0.6 * Math.max(pL, pR)
      };
    }

    function frame(now) {
      if (!start) start = now;
      var t = (now - start) / 1000;
      // About 30 frames a second is plenty for ASCII, and half the work.
      if (now - lastFrame < 30) { requestAnimationFrame(frame); return; }
      lastFrame = now;

      // A try: a burst of typing, then a layer turns.
      if (t >= nextTry && !turn) {
        var n = 5 + ((Math.random() * 5) | 0);
        for (var k = 0, at = t; k < n; k++, at += 0.06 + Math.random() * 0.06) keys.push(at);
        var axis = (Math.random() * 3) | 0;
        turn = { move: { axis: axis, layer: Math.random() < 0.5 ? -1 : 1, dir: Math.random() < 0.5 ? -1 : 1 }, from: at };
        nextTry = at + 0.3 + (Math.random() < 0.35 ? 2.2 : 0.5) + Math.random() * 0.6;
        if (keys.length > 40) keys.splice(0, keys.length - 40);
      }
      if (turn && t >= turn.from) {
        var p = clamp((t - turn.from) / 0.25, 0, 1);
        cube.turning = turn.move;
        cube.angle = 90 * turn.move.dir * (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2);
        if (p >= 1) { cube.bake(turn.move); turn = null; }
      }

      var state = scene(t);
      var data = grid.sample(function (ctx, W, H) { drawScene(ctx, W, H, sq, cube, state); });
      grid.paint(data, { t: t, ambient: 1, shimmer: true, boot: clamp(t / 1.1, 0, 1) });
      requestAnimationFrame(frame);
    }

    loadSquirrel().then(function (s) {
      sq = s;
      canvas.hidden = false;
      grid = Grid(canvas, function (W) { return W < 420 ? 6 : 7; }, 2);
      grid.bloom = 0.55;
      window.addEventListener("resize", function () {
        grid.resize();
        if (still) grid.paint(grid.sample(function (ctx, W, H) { drawScene(ctx, W, H, sq, cube, scene(0)); }));
      });
      if (still) {
        grid.paint(grid.sample(function (ctx, W, H) { drawScene(ctx, W, H, sq, cube, scene(0)); }));
      } else {
        requestAnimationFrame(frame);
      }
    }, function () { /* no picture (or it can't be read): the page is fine without it */ });
  }

  if (!page) { beWorker(); return; }

  var page404 = document.querySelector(".squrl404");
  if (page404) play404(page404);

  window.Ascii = {
    SPOT: SPOT,
    Grid: Grid,
    Cube: Cube,
    loadSquirrel: loadSquirrel,
    drawScene: drawScene,
    heroCube: heroCube,
    coverZoom: coverZoom,
    decode: decode,
    seeded: seeded
  };
})();
