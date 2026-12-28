// Opens the pages in a real (hidden) Chrome and checks what you'd see:
// - the bar at the top, at phone sizes: my name is there, in its colours, and everything
//   fits. The Java tests can only read the HTML, and the name was in the HTML all along: it
//   was the stylesheet that hid it on phones.
// - the two colour schemes: the switch, and that the choice is remembered (theme.js).
// - the shows that play once a visit, and that the page rests when there's nothing to draw.
// - the network on the activity page: that a drag turns it every way, and phones can scroll past.
// - the instant tabs (tabs.js), and that nothing piles up however many times you use them.
// Node talks to Chrome directly, so there's nothing to install. No Chrome: these are skipped.
const { test, before, after } = require("node:test");
const assert = require("node:assert");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");

const SITE = path.join(__dirname, "../..");
const PAGES = { "/": "index.html", "/work": "work.html", "/activity": "activity.html", "/resume": "resume.html", "/contact": "contact.html", "/terminal": "terminal.html" };
const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml" };
// Chrome if it's installed, or the copy a tool called Playwright keeps on my Mac.
const KEPT = path.join(os.homedir(), "Library/Caches/ms-playwright");
const CHROME = [
  process.env.CHROME,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  ...(fs.existsSync(KEPT) ? fs.readdirSync(KEPT) : []).map((name) => path.join(KEPT, name, "chrome-headless-shell-mac-arm64/chrome-headless-shell")),
].find((file) => file && fs.existsSync(file));
// On GitHub's machine a skipped test would look like a pass, so there it has to run.
const SKIP = !CHROME && !process.env.CI && "needs Chrome";

let site, chrome, profile, socket, send;

before(async () => {
  if (SKIP) return;
  // Just the files, straight from the folder, on any free port.
  site = http.createServer((ask, reply) => {
    const file = path.join(SITE, PAGES[ask.url] || path.basename(ask.url));
    if (!fs.existsSync(file)) return reply.writeHead(404).end();
    reply.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" }).end(fs.readFileSync(file));
  });
  await new Promise((done) => site.listen(0, "127.0.0.1", done));

  // Chrome prints the address to control it at. --no-sandbox is for GitHub's test machine,
  // which doesn't allow Chrome's own; the only pages it opens are ours.
  profile = fs.mkdtempSync(path.join(os.tmpdir(), "site-browser-"));
  chrome = spawn(CHROME, ["--headless", "--no-sandbox", "--no-first-run", "--remote-debugging-port=0", "--user-data-dir=" + profile, "about:blank"]);
  const port = await new Promise((done, fail) => {
    let said = "";
    chrome.on("error", fail);
    chrome.on("exit", () => fail(new Error("Chrome closed: " + said)));
    chrome.stderr.on("data", (text) => {
      said += text;
      const found = said.match(/ws:\/\/[^:]+:(\d+)\//);
      if (found) done(found[1]);
    });
  });
  const tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  socket = new WebSocket(tabs.find((tab) => tab.type === "page").webSocketDebuggerUrl);
  await new Promise((done) => socket.addEventListener("open", done));

  // Each request gets a number, and Chrome's answer comes back with the same one.
  let last = 0;
  const waiting = new Map();
  socket.addEventListener("message", (event) => {
    const answer = JSON.parse(event.data);
    if (!waiting.has(answer.id)) return;
    const { done, fail } = waiting.get(answer.id);
    waiting.delete(answer.id);
    if (answer.error || answer.result.exceptionDetails) fail(new Error(JSON.stringify(answer.error || answer.result.exceptionDetails)));
    else done(answer.result);
  });
  send = (method, params) => new Promise((done, fail) => {
    waiting.set(++last, { done, fail });
    socket.send(JSON.stringify({ id: last, method, params }));
  });
  await send("Page.enable"); // or the scripts the tests put in a page before its own never run
});

after(async () => {
  if (site) site.close();
  if (socket) socket.close();
  if (!chrome) return;
  if (chrome.exitCode === null) {
    const closed = new Promise((done) => chrome.once("exit", done));
    chrome.kill();
    await closed;
  }
  fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
});

// Runs inside the page: lists what's wrong with the bar, or nothing.
function problems(phone, terminal) {
  const wrong = [];
  const say = (ok, what) => { if (!ok) wrong.push(what); };
  // On screen, inside the edges, and with nothing on top of it.
  const shows = (el) => {
    const box = el.getBoundingClientRect();
    if (!box.width || !box.height || box.left < 0 || box.right > innerWidth + 0.5 || box.top < 0) return false;
    const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return !!top && el.contains(top);
  };
  const brand = document.querySelector(".tabline .brand");
  const look = getComputedStyle(brand);
  say(shows(brand), "my name isn't showing");
  say(brand.textContent === "coding_squrl", "the name says " + brand.textContent);
  say(brand.pathname === "/", "the name doesn't link home");
  say(brand.getBoundingClientRect().top < 10, "the name isn't at the top");
  say(parseFloat(look.fontSize) >= 13, "the name is too small to read");
  say(look.backgroundImage.includes("gradient") && look.webkitBackgroundClip === "text", "the name has lost its gradient");
  // No letters painted separately, or only part of the name would have the full gradient.
  say([...brand.children].every((part) => getComputedStyle(part).backgroundImage === "none"), "part of the name has its own colours");

  say(document.documentElement.scrollWidth <= innerWidth, "the page scrolls sideways");
  const links = [...document.querySelectorAll(".tabline a")].filter((a) => a.getClientRects().length);
  for (const a of links) {
    const box = a.getBoundingClientRect();
    say(shows(a) && a.scrollWidth <= a.clientWidth + 1, a.textContent + " doesn't fit");
    if (phone) say(box.width >= 44 && box.height >= 44, a.textContent + " is too small to tap");
  }
  // The terminal page keeps only the name and its own tab on phones, on purpose.
  if (!terminal) {
    say(links.filter((a) => a.closest(".nav-links")).length === 5, "a page name is missing");
    if (phone) say(links.some((a) => a.matches(".tabline-mail")), "the email is missing");
  }
  return wrong;
}

// Opens a page and waits for it, its styles and its font.
async function open(page, width, ends = page) {
  await send("Emulation.setDeviceMetricsOverride", { width, height: 844, deviceScaleFactor: 1, mobile: width < 900 });
  const at = `http://127.0.0.1:${site.address().port}`, address = at + ends;
  await send("Page.navigate", { url: "about:blank" }); // so that opening the same page again is a new load
  await send("Page.navigate", { url: at + page });
  await run(`(async () => {
    while (location.href !== ${JSON.stringify(address)} || document.readyState !== "complete") await new Promise((r) => setTimeout(r, 20));
    await document.fonts.ready;
  })()`);
}
// Runs some JavaScript in the page and gives back its answer.
async function run(expression) {
  return (await send("Runtime.evaluate", { awaitPromise: true, returnByValue: true, userGesture: true, expression })).result.value;
}

for (const width of [320, 360, 390, 430, 768, 900, 1000]) {
  test(`my name is at the top of every page, and the bar fits, ${width}px wide`, { skip: SKIP }, async () => {
    for (const page of Object.keys(PAGES)) {
      await open(page, width);
      // The terminal page's intro covers everything while it plays, so it's taken away first.
      await run(`document.querySelectorAll(".ascii-intro, .cookie-banner").forEach((el) => el.remove())`);
      assert.deepStrictEqual(await run(`(${problems})(${width < 900}, ${page === "/terminal"})`), [], page);
    }
  });
}

// What the page says about its colour scheme: which is on, the link colour that gives, what
// the button in the statusline says, which button on the phone is pressed, and the phone
// browser's bar.
const SCHEME = `(() => {
  const root = document.documentElement;
  const shown = [...document.querySelectorAll(".ll-scheme span")].filter((el) => getComputedStyle(el).display !== "none");
  return {
    on: root.dataset.colorscheme,
    accent: getComputedStyle(root).getPropertyValue("--accent").trim(),
    says: shown.map((el) => el.textContent).join(),
    pressed: [...document.querySelectorAll('.scheme [aria-pressed="true"]')].map((b) => b.textContent).join(),
    bar: document.querySelector('meta[name="theme-color"]').content,
    top: getComputedStyle(root).getPropertyValue("--nv-pane").trim(),
  };
})()`;
const RASTA = { on: "rasta", accent: "#e6c02a", says: "rasta", pressed: "rasta", bar: "#0e0e0e", top: "#0e0e0e" };
const QUIET = { on: "quiet", accent: "#d6d6d3", says: "quiet", pressed: "quiet", bar: "#0f0f0f", top: "#0f0f0f" };

test("rasta is on until you switch, and quiet is remembered on every page", { skip: SKIP }, async () => {
  await open("/", 1440);
  await run("localStorage.clear()");
  for (const page of Object.keys(PAGES)) {
    await open(page, 1440);
    assert.deepStrictEqual(await run(SCHEME), RASTA, page);
  }
  await run(`window.same = true; document.querySelector(".ll-scheme").click()`);
  assert.deepStrictEqual(await run(SCHEME), QUIET);
  assert.strictEqual(await run("window.same"), true, "the page didn't reload");
  assert.strictEqual(await run(`document.querySelector(".scheme-said").textContent`), "colorscheme quiet");
  for (const page of Object.keys(PAGES)) {
    await open(page, 1440);
    assert.deepStrictEqual(await run(SCHEME), QUIET, page);
  }
  await run(`document.querySelector(".ll-scheme").click()`);
  assert.deepStrictEqual(await run(SCHEME), RASTA);
});

test("on phones the switch is in the links sheet, and big enough to tap", { skip: SKIP }, async () => {
  for (const page of ["/", "/terminal"]) {
    await open(page, 320);
    await run(`document.querySelectorAll(".ascii-intro").forEach((el) => el.remove()); document.querySelector('.ll-sheet[data-sheet="links"]').click(); new Promise((r) => setTimeout(r, 400))`);
    const wrong = await run(`[...document.querySelectorAll(".scheme button")].filter((b) => {
      const box = b.getBoundingClientRect();
      const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      return box.width < 44 || box.height < 44 || box.right > innerWidth || top !== b;
    }).map((b) => b.textContent)`);
    assert.deepStrictEqual(wrong, [], page);
    await run(`document.querySelector('[data-scheme="quiet"]').click()`);
    assert.deepStrictEqual(await run(SCHEME), QUIET, page);
    await run(`document.querySelector('[data-scheme="rasta"]').click()`);
    assert.deepStrictEqual(await run(SCHEME), RASTA, page);
  }
});

test("typing :colorscheme to the agent switches it too", { skip: SKIP }, async () => {
  await open("/work", 1440);
  const type = (words) => run(`document.querySelector(".agent-input input").value = ${JSON.stringify(words)};
    document.querySelector(".agent-input").requestSubmit()`);
  await type(":colorscheme quiet");
  assert.deepStrictEqual(await run(SCHEME), QUIET);
  await type("Colorscheme rasta");
  assert.deepStrictEqual(await run(SCHEME), RASTA);
});

test("if the browser won't keep the choice, or it's nonsense, the site is rasta", { skip: SKIP }, async () => {
  const { identifier } = await send("Page.addScriptToEvaluateOnNewDocument", {
    source: `Object.defineProperty(window, "localStorage", { get() { throw new Error("blocked"); } })` });
  await open("/work", 1440);
  assert.deepStrictEqual(await run(SCHEME), RASTA);
  await run(`document.querySelector(".ll-scheme").click()`); // still works, for this page
  assert.deepStrictEqual(await run(SCHEME), QUIET);
  await send("Page.removeScriptToEvaluateOnNewDocument", { identifier });
  await open("/", 1440);
  await run(`localStorage.setItem("colorscheme", "nonsense")`);
  await open("/work", 1440);
  assert.deepStrictEqual(await run(SCHEME), RASTA);
  await run("localStorage.clear()");
});

// ===== Once a visit =====
// Put in every page before its own scripts: writes down what plays, and what the cube's worker
// is told. Each test starts a new visit by emptying the session's storage.
const WATCH = `
  window.seen = { scrambled: 0, typed: 0, cover: false, cube: [] };
  new MutationObserver((changes) => changes.forEach((c) => {
    if (c.type === "attributes" && c.target.dataset.decoding) seen.scrambled++;
    if (c.type === "childList" && c.target.matches && c.target.matches(".agent-log") && c.removedNodes.length) seen.typed++;
  })).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-decoding"] });
  (function look() {
    const cover = document.querySelector(".ascii-intro");
    if (cover && getComputedStyle(cover).display !== "none" && getComputedStyle(cover).visibility !== "hidden") seen.cover = true;
    if (document.readyState !== "complete") requestAnimationFrame(look);
  })();
  if (window.Worker) {
    const say = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (said, ...rest) { if ("go" in said) seen.cube.push(said.go); if (said.colours && !said.canvas) seen.tint = said.colours.tint; return say.call(this, said, ...rest); };
  }`;
async function watching(test, extra = "") {
  const { identifier } = await send("Page.addScriptToEvaluateOnNewDocument", { source: extra + WATCH });
  try {
    await open("/contact", 1440);
    if (!extra) await run("sessionStorage.clear()");
    await test();
  } finally {
    await send("Page.removeScriptToEvaluateOnNewDocument", { identifier });
  }
}
const SEEN = `new Promise((r) => setTimeout(r, 300)).then(() => ({ scrambled: seen.scrambled > 0, typed: seen.typed > 0, cover: seen.cover }))`;
const NOTHING = { scrambled: false, typed: false, cover: false };
// The terminal's finished code is on screen, the way the page's own HTML has it.
const SESSION = `(() => {
  const lines = [...document.querySelectorAll(".term-screen .term-lines li")];
  return lines.length === 18 && lines.every((li) => li.getClientRects().length && getComputedStyle(li).opacity === "1") && !document.querySelector(".term-sr");
})()`;

test("headings scramble on the first page of a visit, and are just there on the others", { skip: SKIP }, () => watching(async () => {
  await open("/work", 1440);
  assert.strictEqual((await run(SEEN)).scrambled, true, "the first page");
  for (const page of ["/activity", "/contact", "/", "/work"]) {
    await open(page, 1440);
    assert.strictEqual((await run(SEEN)).scrambled, false, page);
  }
}));

test("the agent types its opening once a visit, and a reload doesn't start it again", { skip: SKIP }, () => watching(async () => {
  const words = `document.querySelector(".agent-log").textContent.replace(/\\s+/g, " ").trim()`;
  await open("/", 1440);
  assert.strictEqual((await run(SEEN)).typed, true);
  await open("/work", 1440);
  await open("/", 1440);
  assert.strictEqual((await run(SEEN)).typed, false);
  const all = await run(`fetch("/").then((r) => r.text()).then((html) => { const document = new DOMParser().parseFromString(html, "text/html"); return ${words}; })`);
  assert.strictEqual(await run(words), all);
}));

test("the terminal's show plays once a visit, or when it's asked for", { skip: SKIP }, () => watching(async () => {
  await open("/terminal", 1440);
  assert.strictEqual((await run(SEEN)).cover, true);
  await open("/terminal", 1440);
  assert.deepStrictEqual(await run(SEEN), NOTHING);
  assert.strictEqual(await run(SESSION), true, "it's all there");
  await open("/work", 1440);
  await open("/terminal#run", 1440, "/terminal");
  assert.strictEqual((await run(SEEN)).cover, false, "Run it again goes straight to the session");
  assert.strictEqual(await run(SESSION), false);
}));

test("if the browser won't remember the visit, everything is finished from the start", { skip: SKIP }, () => watching(async () => {
  for (const page of ["/work", "/", "/terminal"]) {
    await open(page, 1440);
    assert.deepStrictEqual(await run(SEEN), NOTHING, page);
  }
  assert.strictEqual(await run(SESSION), true);
}, `Object.defineProperty(window, "sessionStorage", { get() { throw new Error("blocked"); } });`));

test("with less motion, nothing scrambles or types", { skip: SKIP }, async () => {
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  try {
    await watching(async () => {
      for (const page of ["/work", "/"]) {
        await open(page, 1440);
        assert.deepStrictEqual(await run(SEEN), NOTHING, page);
      }
    });
  } finally {
    await send("Emulation.setEmulatedMedia", { features: [] });
  }
});

// ===== Resting =====
test("the cube is drawn off the page, and stops while you scroll or can't see it", { skip: SKIP }, () => watching(async () => {
  const until = (what) => run(`(async () => {
    for (let i = 0; i < 100 && !(${what}); i++) await new Promise((r) => setTimeout(r, 50));
    return ${what};
  })()`);
  await open("/", 1440);
  assert.strictEqual(await until("seen.cube.at(-1) === true"), true, "it turns");
  await run(`document.querySelector(".ll-scheme").click()`);
  assert.ok(await run("Array.isArray(seen.tint)"), "it's told the quiet colours");
  await run(`document.querySelector(".ll-scheme").click()`);
  assert.strictEqual(await run("seen.tint"), null, "and rasta's again");
  await run("seen.cube.length = 0; scrollTo({ top: 5, behavior: 'instant' })");
  assert.strictEqual(await until("seen.cube.length > 1 && seen.cube.at(-1) === true"), true, "it carries on after a scroll");
  assert.strictEqual(await run("seen.cube[0]"), false, "it stopped for the scroll");
  await run("scrollTo({ top: document.body.scrollHeight, behavior: 'instant' })");
  await run("new Promise((r) => setTimeout(r, 400))");
  assert.strictEqual(await run("seen.cube.at(-1)"), false, "it's off screen");
}));

test("a line number past 99 isn't cut off on a phone", { skip: SKIP }, async () => {
  await open("/activity", 390);
  const cut = await run(`(async () => {
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" });
    await new Promise((r) => setTimeout(r, 300));
    const number = document.querySelector(".gutter b"), text = document.createRange();
    number.textContent = "188"; // however long the page is in this test
    text.selectNodeContents(number);
    const end = text.getBoundingClientRect().right, contain = getComputedStyle(number).contain;
    const clips = /strict|content|paint/.test(contain) || getComputedStyle(number).overflowX !== "visible";
    return { cut: clips && end > number.getBoundingClientRect().right, offEdge: end > document.querySelector(".gutter").getBoundingClientRect().right };
  })()`);
  assert.deepStrictEqual(cut, { cut: false, offEdge: false });
});

test("the line numbers, the cursor's line and the scrollbar follow the page", { skip: SKIP }, async () => {
  await open("/work", 1440);
  const look = () => run(`(async () => {
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const band = document.querySelector(".cursorline").getBoundingClientRect(), number = document.querySelector(".gutter b").getBoundingClientRect();
    return { off: Math.abs(band.top + band.height / 2 - number.top - number.height / 2), line: Number(document.querySelector(".gutter b").textContent), bar: document.querySelector(".scrollthumb").getBoundingClientRect().top };
  })()`);
  const top = await look();
  await run("scrollTo({ top: 1500, behavior: 'instant' })");
  const later = await look();
  for (const at of [top, later]) assert.ok(at.off < 2, "the number is on the cursor's line, not " + at.off + "px away");
  assert.ok(later.line > top.line && later.bar > top.bar);
});

// ===== Instant tabs =====
const click = (selector) => run(`document.querySelector(${JSON.stringify(selector)}).click()`);
const tab = (href) => click(`.tabline .nav-links a[href="${href}"]`);
// Waits for a page to be the one showing, and says whether it came without a full load.
const arrived = (page) => run(`(async () => {
  for (let i = 0; i < 200 && !(document.body && document.body.dataset.page === "${page}" && document.readyState === "complete"); i++) await new Promise((r) => setTimeout(r, 20));
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  return { page: document.body.dataset.page, instant: window.same === true };
})()`);
const HREFS = { home: "./", work: "work", activity: "activity", resume: "resume", contact: "contact" };

test("a tab swaps the page in place, and everything about it follows", { skip: SKIP }, async () => {
  await open("/", 1440);
  await run("window.same = true");
  for (const page of ["work", "activity", "resume", "contact", "home"]) {
    await tab(HREFS[page]);
    assert.deepStrictEqual(await arrived(page), { page, instant: true });
    const now = await run(`(async () => {
      const real = new DOMParser().parseFromString(await (await fetch(location.pathname)).text(), "text/html");
      const say = (doc) => [doc.title, doc.querySelector('meta[name="description"]').content, doc.querySelector('link[rel="canonical"]').href,
        doc.querySelector("#editor h1").textContent, !!doc.querySelector("#term"), doc.querySelector(".ll-file").textContent,
        doc.querySelector('.tabline [aria-current="page"]').getAttribute("href")];
      return { path: location.pathname, same: JSON.stringify(say(document)) === JSON.stringify(say(real)), title: document.title,
        focus: document.activeElement.id, said: [...document.querySelectorAll('[role="status"]')].map((el) => el.textContent), top: scrollY,
        lines: Number(document.querySelector(".gutter b").textContent) > 0, thumbs: document.querySelectorAll(".scrollthumb").length };
    })()`);
    assert.strictEqual(now.path, page === "home" ? "/" : "/" + page);
    assert.ok(now.same, page + " says what its own address says");
    assert.strictEqual(now.focus, "editor");
    assert.ok(now.said.includes(now.title), "the new title is announced");
    assert.deepStrictEqual([now.top, now.lines, now.thumbs], [0, true, 1]);
  }
});

test("back and forward return to the page and the place on it", { skip: SKIP }, async () => {
  const place = "Math.round(scrollY)";
  await open("/work", 1440);
  await run("window.same = true; scrollTo({ top: 900, behavior: 'instant' })");
  await tab("activity");
  await arrived("activity");
  await run("scrollTo({ top: 400, behavior: 'instant' })");
  await tab("contact");
  await arrived("contact");
  await run("history.back()");
  assert.deepStrictEqual(await arrived("activity"), { page: "activity", instant: true });
  assert.strictEqual(await run(place), 400);
  await run("history.back()");
  assert.deepStrictEqual(await arrived("work"), { page: "work", instant: true });
  assert.strictEqual(await run(place), 900);
  await run("history.go(2)");
  assert.deepStrictEqual(await arrived("contact"), { page: "contact", instant: true });
  await run("history.go(-1)");
  await arrived("activity");
  assert.strictEqual(await run(place), 400);
  // A reload stays where it was too.
  await run("window.same = false; location.reload()");
  await run("new Promise((r) => setTimeout(r, 300))").catch(() => {});
  assert.deepStrictEqual(await arrived("activity"), { page: "activity", instant: false });
  assert.strictEqual(await run(place), 400);
});

test("a new tab, another button or a held key is left to the browser", { skip: SKIP }, async () => {
  await open("/", 1440);
  const left = await run(`[{ metaKey: true }, { ctrlKey: true }, { shiftKey: true }, { button: 1 }].map((how) => {
    let stopped;
    const look = (e) => { stopped = e.defaultPrevented; e.preventDefault(); };
    window.addEventListener("click", look, { once: true });
    document.querySelector('.tabline a[href="work"]').dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ...how }));
    return stopped;
  })`);
  assert.deepStrictEqual(left, [false, false, false, false]);
  assert.strictEqual(await run("location.pathname"), "/");
});

test("if a page can't be fetched, or it's from a newer site, it's a full load", { skip: SKIP }, async () => {
  const newer = `window.fetch = ((real) => async (...ask) => new Response((await (await real(...ask)).text()).replace('src="motion.js"', 'src="motion.js?v=new"'), { status: 200 }))(window.fetch)`;
  for (const broken of [`window.fetch = () => Promise.reject(new Error("offline"))`, newer]) {
    const { identifier } = await send("Page.addScriptToEvaluateOnNewDocument", { source: broken });
    await open("/contact", 1440);
    await send("Page.removeScriptToEvaluateOnNewDocument", { identifier });
    await run("window.same = true");
    await tab("work");
    await run("new Promise((r) => setTimeout(r, 300))").catch(() => {}); // the page it ran on has gone
    assert.deepStrictEqual(await arrived("work"), { page: "work", instant: false });
  }
});

test("the colour switches all work after a tab change", { skip: SKIP }, async () => {
  await open("/", 1440);
  await run("localStorage.clear(); window.same = true");
  await tab("work");
  await arrived("work");
  await click(".ll-scheme");
  assert.deepStrictEqual(await run(SCHEME), QUIET);
  await run(`document.querySelector(".agent-input input").value = ":colorscheme rasta"; document.querySelector(".agent-input").requestSubmit()`);
  assert.deepStrictEqual(await run(SCHEME), RASTA);
  await click('.scheme [data-scheme="quiet"]');
  await tab("activity");
  await arrived("activity");
  assert.deepStrictEqual(await run(SCHEME), QUIET);
  await click('.scheme [data-scheme="rasta"]');
  assert.deepStrictEqual(await run(SCHEME), RASTA);
  assert.strictEqual(await run("window.same"), true);
});

// Counts what's running: everything that would pile up if a page didn't stop cleanly.
const COUNT = `(() => {
  window.live = { timers: new Set(), workers: 0, eyes: 0 };
  const { setInterval: every, clearInterval: stop } = window;
  window.setInterval = (...a) => { const id = every(...a); live.timers.add(id); return id; };
  window.clearInterval = (id) => { live.timers.delete(id); stop(id); };
  const end = Worker.prototype.terminate;
  window.Worker = class extends Worker { constructor(...a) { super(...a); live.workers++; } terminate() { live.workers--; end.call(this); } };
  for (const name of ["IntersectionObserver", "ResizeObserver"]) {
    window[name] = class extends window[name] {
      observe(...a) { if (!this.on) { this.on = true; live.eyes++; } super.observe(...a); }
      disconnect() { if (this.on) { this.on = false; live.eyes--; } super.disconnect(); }
    };
  }
})()`;
test("fifty tab changes leave nothing behind", { skip: SKIP }, async () => {
  const { identifier } = await send("Page.addScriptToEvaluateOnNewDocument", { source: COUNT });
  try {
    await open("/", 1440);
    await run("window.same = true");
    const lap = async () => {
      for (const page of ["work", "activity", "resume", "contact", "home"]) { await tab(HREFS[page]); await arrived(page); }
    };
    const count = async () => {
      await run("new Promise((r) => setTimeout(r, 1200))"); // the cube's worker needs a moment to start
      await send("HeapProfiler.collectGarbage");
      const { nodes, jsEventListeners } = await send("Memory.getDOMCounters");
      const { usedSize } = await send("Runtime.getHeapUsage");
      return { ...(await run(`({ timers: live.timers.size, workers: live.workers, eyes: live.eyes, canvases: document.querySelectorAll("canvas").length })`)),
        nodes, listeners: jsEventListeners, megabytes: usedSize / 1e6 };
    };
    await lap();
    const first = await count();
    for (let i = 0; i < 10; i++) await lap();
    const last = await count();
    assert.strictEqual(await run("window.same"), true, "without a full load");
    for (const what of ["timers", "workers", "canvases"]) assert.strictEqual(last[what], first[what], what);
    assert.ok(last.eyes <= first.eyes + 2, `observers: ${first.eyes}, then ${last.eyes}`);
    assert.ok(last.listeners <= first.listeners * 1.1, `listeners: ${first.listeners}, then ${last.listeners}`);
    assert.ok(last.nodes <= first.nodes * 1.1, `nodes: ${first.nodes}, then ${last.nodes}`);
    assert.ok(last.megabytes <= first.megabytes * 1.15 + 0.5, `memory: ${first.megabytes} MB, then ${last.megabytes} MB`);
    if (process.env.SHOW) console.log(first, last);
  } finally {
    await send("Page.removeScriptToEvaluateOnNewDocument", { identifier });
  }
});

// ===== Turning the network =====
// Notes where each node is drawn, and how many frames there have been. The links are always drawn
// in the same order, so the end of link 3 is the same node in every frame. The circles are drawn
// far to near, so the last is the one in front.
const DRAWN = `(() => {
  const real = CanvasRenderingContext2D.prototype, was = {};
  const seen = window.net = { frames: 0, ends: [], circles: [] };
  const note = {
    clearRect() { seen.frames++; seen.ends = []; seen.circles = []; },
    lineTo(x, y) { seen.ends.push({ x, y }); },
    arc(x, y, r) { seen.circles.push({ x, y, r }); }
  };
  for (const name in note) {
    was[name] = real[name];
    real[name] = function (...all) {
      if (this.canvas.closest(".network-stage")) note[name](...all);
      return was[name].apply(this, all);
    };
  }
})()`;
const frames = "await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));";
// Opens the activity page with the network drawn. With less motion it only moves when it's moved.
async function network(width, test) {
  const { identifier } = await send("Page.addScriptToEvaluateOnNewDocument", { source: DRAWN });
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await send("Emulation.setTouchEmulationEnabled", { enabled: width < 900, maxTouchPoints: 5 });
  try {
    await open("/activity", width);
    await networkDrawn();
    await test();
  } finally {
    await send("Emulation.setTouchEmulationEnabled", { enabled: false });
    await send("Emulation.setEmulatedMedia", { features: [] });
    await send("Page.removeScriptToEvaluateOnNewDocument", { identifier });
  }
}
const networkDrawn = () => run(`(async () => { while (!net.circles.length || !document.querySelector(".network.is-drawn")) await new Promise((r) => setTimeout(r, 20)); ${frames} })()`);
// The node nearest to you that a link ends at, and where it is now.
const inFront = () => run(`(() => {
  const near = net.circles.slice(-6).map((c) => ({ x: c.x, y: c.y, link: net.ends.findIndex((e) => Math.hypot(e.x - c.x, e.y - c.y) < 0.01) }));
  return near.reverse().find((c) => c.link >= 0);
})()`);
const nodeNow = (link) => run(`(async () => { ${frames} return { ...net.ends[${link}], scrolled: scrollY }; })()`);
// A real drag, by Chrome's own mouse or finger, so the page scrolls if a person's would.
async function drag(how, from, x, y) {
  const steps = 4;
  for (let i = 0; i <= steps + 1; i++) {
    const at = { x: from.x + x * Math.min(i, steps) / steps, y: from.y + y * Math.min(i, steps) / steps };
    if (how === "mouse") await send("Input.dispatchMouseEvent", { type: i ? i > steps ? "mouseReleased" : "mouseMoved" : "mousePressed", button: "left", buttons: i > steps ? 0 : 1, clickCount: 1, ...at });
    else await send("Input.dispatchTouchEvent", { type: i ? i > steps ? "touchEnd" : "touchMove" : "touchStart", touchPoints: i > steps ? [] : [at] });
    await run(`(async () => { ${frames} })()`);
  }
}
// The middle of the network (beside the logo, so a drag starts on the space between nodes too).
const middle = () => run(`(() => {
  const box = document.querySelector(".network-stage canvas").getBoundingClientRect(), title = document.querySelector(".network-words .lead").getBoundingClientRect().bottom;
  return { x: box.left + box.width / 2 + 25, y: (title + box.top + box.height * 0.94) / 2 + 25, left: box.left, right: box.right, title };
})()`);

for (const [how, width] of [["mouse", 1440], ["touch", 320], ["touch", 390], ["touch", 430]]) {
  test(`dragging the network turns it every way, following the ${how}, ${width}px wide`, { skip: SKIP }, () => network(width, async () => {
    const from = await middle();
    for (const [x, y] of [[0, 60], [0, -60], [60, 0], [-60, 0], [60, 60], [-60, -60], [60, -60]]) {
      const was = await inFront();
      await drag(how, from, x, y);
      const now = await nodeNow(was.link);
      const went = `dragged ${x}, ${y}: the front went ${Math.round(now.x - was.x)}, ${Math.round(now.y - was.y)}`;
      if (x) assert.ok((now.x - was.x) * Math.sign(x) > 5, went);
      if (y) assert.ok((now.y - was.y) * Math.sign(y) > 5, went);
      assert.strictEqual(now.scrolled, 0, "the page stays where it is");
    }
  }));

  test(`the network can be seen from right above and right below, ${how}, ${width}px wide`, { skip: SKIP }, () => network(width, async () => {
    // Looking straight down (or up), turning it sideways brings nothing nearer: every node stays
    // the size it is. Dragging on doesn't turn it over.
    const from = await middle(), sizes = () => run("net.circles.map((c) => c.r.toFixed(3)).sort().join()");
    for (const way of [1, -1]) {
      for (let i = 0; i < 3; i++) await drag(how, { x: from.x, y: from.y - way * 120 }, 0, way * 240);
      const there = await sizes();
      await drag(how, from, 60, 0);
      assert.strictEqual(await sizes(), there, way > 0 ? "from above" : "from below");
      await drag(how, from, 0, way * 60);
      assert.strictEqual(await sizes(), there, "it stops there");
    }
  }));
}

for (const width of [320, 360, 390, 430]) {
  test(`a phone can always scroll past the network, ${width}px wide`, { skip: SKIP }, () => network(width, async () => {
    const at = await middle();
    const looks = () => run("JSON.stringify(net.ends)");
    const was = await looks();
    for (const [where, from] of [["the title", { x: at.x, y: at.title - 10 }], ["the left", { x: at.left + 22, y: at.y }], ["the right", { x: at.right - 22, y: at.y }]]) {
      await drag("touch", from, 0, -120);
      assert.ok(await run("scrollY") > 60, "a swipe up from " + where + " scrolls");
      assert.strictEqual(await looks(), was, "and doesn't turn it");
      await run("scrollTo({ top: 0, behavior: 'instant' }); new Promise((r) => setTimeout(r, 250))");
    }
    // Someone swiping again before the page has stopped is scrolling past, not grabbing it.
    await drag("touch", { x: at.right - 22, y: at.y }, 0, -60);
    const first = await run("scrollY");
    await drag("touch", at, 0, -60);
    assert.ok(await run("scrollY") > first + 20, "a second swipe carries on");
  }));
}

test("a tap still lights a node, and two fingers still zoom", { skip: SKIP }, () => network(390, async () => {
  const hint = await run(`document.querySelector(".network-note").textContent`);
  const box = await middle();
  const node = await run(`(() => {
    const hub = net.circles.find((c) => net.circles.every((d) => d.r <= c.r));
    const far = net.circles.filter((c) => c !== hub).sort((a, b) => b.r - a.r)[0], box = document.querySelector(".network-stage canvas").getBoundingClientRect();
    return { x: far.x + box.left, y: far.y + box.top };
  })()`);
  await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [node] });
  await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await run("new Promise((r) => setTimeout(r, 400))");
  assert.notStrictEqual(await run(`document.querySelector(".network-note").textContent`), hint, "the note is about the node");

  const spread = () => run("Math.max(...net.ends.map((e) => e.x)) - Math.min(...net.ends.map((e) => e.x))");
  const was = await spread();
  const two = (gap) => [{ x: box.x - gap, y: box.y, id: 0 }, { x: box.x + gap, y: box.y, id: 1 }];
  await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: two(30) });
  for (let gap = 35; gap <= 60; gap += 5) await send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: two(gap) });
  await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await run(`(async () => { ${frames} })()`);
  assert.ok(await spread() > was * 1.5, "it's bigger");
  assert.deepStrictEqual(await run("[scrollY, visualViewport.scale]"), [0, 1], "and the page isn't");
}));

test("the arrow keys turn the network the way they point, then it rests, after a tab change too", { skip: SKIP }, () => network(1440, async () => {
  await tab(HREFS.work);
  await arrived("work");
  await run("net.circles = []");
  await tab(HREFS.activity);
  await arrived("activity");
  await networkDrawn();
  for (const [key, x, y] of [["ArrowUp", 0, -1], ["ArrowDown", 0, 1], ["ArrowLeft", -1, 0], ["ArrowRight", 1, 0]]) {
    const was = await inFront();
    await run(`document.querySelector(".network-stage canvas").dispatchEvent(new KeyboardEvent("keydown", { key: "${key}", bubbles: true, cancelable: true }))`);
    const now = await nodeNow(was.link);
    assert.ok((now.x - was.x) * x + (now.y - was.y) * y > 5, `${key}: ${Math.round(now.x - was.x)}, ${Math.round(now.y - was.y)}`);
  }
  const was = await inFront();
  await drag("mouse", await middle(), 0, 60);
  assert.ok((await nodeNow(was.link)).y > was.y + 5, "dragging works after a tab change");
  await run("new Promise((r) => setTimeout(r, 300))");
  const drawn = await run("net.frames");
  await run("new Promise((r) => setTimeout(r, 500))");
  assert.strictEqual(await run("net.frames"), drawn, "nothing is drawn when nothing moves");
}));
