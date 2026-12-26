// Opens every page in a real (hidden) Chrome at phone sizes, and checks the bar at the top:
// my name is there, in its colours, and everything fits. The Java tests can only read the
// HTML, and the name was in the HTML all along: it was the stylesheet that hid it on phones.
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
  profile = fs.mkdtempSync(path.join(os.tmpdir(), "phone-bar-"));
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

for (const width of [320, 360, 390, 430, 768, 900, 1000]) {
  test(`my name is at the top of every page, and the bar fits, ${width}px wide`, { skip: SKIP }, async () => {
    const phone = width < 900;
    await send("Emulation.setDeviceMetricsOverride", { width, height: 844, deviceScaleFactor: 1, mobile: phone });
    for (const page of Object.keys(PAGES)) {
      const address = `http://127.0.0.1:${site.address().port}${page}`;
      await send("Page.navigate", { url: address });
      // Wait for the page, its styles and its font, then look. The terminal page's intro
      // covers everything while it plays, so it's taken away first.
      const { result } = await send("Runtime.evaluate", {
        awaitPromise: true,
        returnByValue: true,
        expression: `(async () => {
          while (location.href !== ${JSON.stringify(address)} || document.readyState !== "complete") await new Promise((r) => setTimeout(r, 20));
          await document.fonts.ready;
          document.querySelectorAll(".ascii-intro, .cookie-banner").forEach((el) => el.remove());
          return (${problems})(${phone}, ${page === "/terminal"});
        })()`,
      });
      assert.deepStrictEqual(result.value, [], page);
    }
  });
}
