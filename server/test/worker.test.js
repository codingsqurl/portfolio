// Tests for the optional AI agent (agent/worker.js). ./run.sh test runs these when Node is
// installed. They never reach Cloudflare or the site: the AI and the pages are stand-ins.
const test = require("node:test");
const assert = require("node:assert");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");

const source = readFileSync(join(__dirname, "../../agent/worker.js"), "utf8");
const worker = import("data:text/javascript," + encodeURIComponent(source)).then((m) => m.default);
globalThis.fetch = async () => new Response("<main><p>I build websites.</p></main>");

const env = { AI: { run: async () => ({ response: "They build websites." }) } };
async function ask(body, options = {}) {
  const request = new Request("https://agent.example/", {
    method: "POST", body, duplex: "half", headers: { Origin: "https://codingsqurl.com", ...options.headers }
  });
  return (await worker).fetch(request, options.env || env);
}

test("a question gets an answer", async () => {
  const res = await ask(JSON.stringify({ question: "What do they build?" }));
  assert.equal(res.status, 200);
  assert.equal((await res.json()).answer, "They build websites.");
});

test("JSON that isn't a question gets 400, not a crash", async () => {
  for (const body of ["null", "5", "[]", '"hi"', "{}", "{oops", ""]) {
    assert.equal((await ask(body)).status, 400, body);
  }
});

test("a body that says it's too long is refused before it's read", async () => {
  let read = false;
  const stream = new ReadableStream({ pull(c) { read = true; c.enqueue(new Uint8Array(10)); c.close(); } }, { highWaterMark: 0 });
  assert.equal((await ask(stream, { headers: { "Content-Length": "999999" } })).status, 413);
  assert.equal(read, false);
});

test("a body that never says how long it is gets cut off", async () => {
  let sent = 0;
  const endless = new ReadableStream({ pull(c) { sent += 1000; c.enqueue(new Uint8Array(1000)); } }, { highWaterMark: 0 });
  assert.equal((await ask(endless)).status, 413);
  assert.ok(sent < 20000, "stopped after " + sent + " bytes");
});

test("other sites can't use it", async () => {
  assert.equal((await ask("{}", { headers: { Origin: "https://evil.example" } })).status, 403);
});
