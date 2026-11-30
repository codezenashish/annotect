import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import test from "node:test";
import { resolveAllowedOrigins, resolveServerPort, startServer } from "../dist/index.js";

const appOrigin = "http://localhost:5173";
const otherOrigin = "http://127.0.0.1:5173";
const sample = {
  htmlTagName: "button",
  boundingRect: { x: 5, y: 10, width: 100, height: 20 },
  computedStyles: { display: "block" },
};

test("CLI port and origin config use validated precedence and safe empty defaults", () => {
  assert.equal(resolveServerPort([], "5151"), 5151);
  assert.equal(resolveServerPort(["--port", "5252"], "5151"), 5252);
  assert.equal(resolveServerPort(["--port=5353"], undefined), 5353);
  assert.throws(() => resolveServerPort(["--port", "0"]), /1 to 65535/);
  assert.throws(() => resolveServerPort(["--port", "nope"]), /integer/);
  assert.deepEqual(resolveAllowedOrigins(""), ["http://localhost:5173", "http://127.0.0.1:5173"]);
  assert.deepEqual(resolveAllowedOrigins("  "), ["http://localhost:5173", "http://127.0.0.1:5173"]);
  assert.deepEqual(resolveAllowedOrigins("http://localhost:3000, ,https://app.example"), [
    "http://localhost:3000", "https://app.example",
  ]);
  assert.throws(() => resolveAllowedOrigins("notaurl"), /valid exact HTTP\(S\) origins/);
});

async function setup(testContext, extraOptions = {}) {
  const pairingToken = randomBytes(32).toString("base64url");
  const server = startServer(0, { pairingToken, ...extraOptions });
  await once(server, "listening");
  testContext.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));

  const { address, port } = server.address();
  assert.equal(address, "127.0.0.1");

  function request(path, requestOptions = {}) {
    const { token, ...rest } = requestOptions;
    const origin = "origin" in requestOptions ? requestOptions.origin : appOrigin;
    const headers = {
      ...(origin !== undefined ? { Origin: origin } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...rest.headers,
    };
    return fetch(`http://127.0.0.1:${port}${path}`, {
      ...rest,
      headers,
    });
  }

  async function pair(origin = appOrigin) {
    const response = await request("/api/pair", { origin, token: pairingToken, method: "POST" });
    assert.equal(response.status, 201);
    return (await response.json()).sessionToken;
  }

  return { port, request, pair, pairingToken };
}

function jsonPost(token, body) {
  return { method: "POST", token, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

test("pairs approved origins and isolates both reads and writes by session", async (context) => {
  const { request, pair, pairingToken } = await setup(context);
  assert.equal((await request("/api/snapshot")).status, 401);
  assert.equal((await request("/api/diagnostics", { token: pairingToken })).status, 401);

  const firstTab = await pair();
  const secondTab = await pair();
  assert.notEqual(firstTab, secondTab);
  assert.equal((await request("/api/snapshot", jsonPost(firstTab, sample))).status, 201);
  assert.deepEqual(await (await request("/api/snapshot", { token: firstTab })).json(), { snapshot: sample });
  assert.deepEqual(await (await request("/api/snapshot", { token: secondTab })).json(), { snapshot: null });
  assert.equal((await request("/api/snapshot", { origin: otherOrigin, token: firstTab })).status, 401);

  const log = { level: "error", message: "First tab diagnostic", timestamp: Date.now() };
  assert.equal((await request("/api/diagnostics", jsonPost(firstTab, log))).status, 201);
  assert.deepEqual((await (await request("/api/diagnostics", { token: firstTab })).json()).logs, [log]);
  assert.deepEqual(await (await request("/api/diagnostics", { token: secondTab })).json(),
    { logs: [], networkFailures: [] });
});

test("preflight returns only the configured origin and data routes require a session", async (context) => {
  const { request, pairingToken } = await setup(context);
  const options = {
    method: "OPTIONS",
    headers: {
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "authorization, content-type",
    },
  };
  const allowed = await request("/api/snapshot", options);
  assert.equal(allowed.status, 204);
  assert.equal(allowed.headers.get("access-control-allow-origin"), appOrigin);
  assert.equal(allowed.headers.get("cache-control"), "no-store");

  const origin = "http://localhost:5174";
  const denied = await request("/api/snapshot", { ...options, origin });
  assert.equal(denied.status, 403);
  assert.equal(denied.headers.get("access-control-allow-origin"), null);
  assert.equal((await request("/api/pair", { method: "POST", origin, token: pairingToken })).status, 403);
  assert.equal((await request("/api/snapshot", jsonPost(undefined, sample))).status, 401);
});

test("enforces payload shape, privacy fields, media type and size", async (context) => {
  const { request, pair } = await setup(context);
  const token = await pair();
  assert.equal((await request("/api/snapshot", jsonPost(token, { ...sample, boundingRect: [] }))).status, 400);
  assert.equal((await request("/api/snapshot", {
    token, method: "POST", body: JSON.stringify(sample),
  })).status, 415);
  assert.equal((await request("/api/snapshot", jsonPost(token, "a".repeat(33_000)))).status, 413);
  const encoder = new TextEncoder();
  const body = new ReadableStream({
    start(controller) {
      for (let index = 0; index < 3; index++) controller.enqueue(encoder.encode("a".repeat(12_000)));
      controller.close();
    },
  });
  assert.equal((await request("/api/snapshot", {
    token, method: "POST", headers: { "Content-Type": "application/json" }, body, duplex: "half",
  })).status, 413);

  const diagnostic = {
    url: "https://example.test/resource",
    method: "GET", message: "Network request failed.", timestamp: Date.now(),
  };
  assert.equal((await request("/api/diagnostics", jsonPost(token, diagnostic))).status, 201);
  assert.equal((await request("/api/diagnostics", jsonPost(token, {
    ...diagnostic, url: `${diagnostic.url}?page=2`,
  }))).status, 400);
});

test("pairing and session credentials expire independently", async (context) => {
  context.mock.timers.enable({ apis: ["Date"], now: 0 });
  const { request, pair, pairingToken } = await setup(context);
  const token = await pair();
  context.mock.timers.setTime(16 * 60_000);
  assert.equal((await request("/api/pair", { method: "POST", token: pairingToken })).status, 401);
  assert.equal((await request("/api/snapshot", { token })).status, 200);
  context.mock.timers.setTime(60 * 60_000);
  assert.equal((await request("/api/snapshot", { token })).status, 401);
});

test("server bounds rate and stored diagnostic count", async (context) => {
  const { request, pair } = await setup(context);
  const token = await pair();
  for (let index = 0; index < 13; index++) {
    const entry = { level: "error", message: String(index), timestamp: Date.now() };
    assert.equal((await request("/api/diagnostics", jsonPost(token, entry))).status, 201);
  }
  const { logs } = await (await request("/api/diagnostics", { token })).json();
  assert.equal(logs.length, 10);
  assert.equal(logs[0].message, "3");

  for (let index = 14; index < 120; index++) {
    assert.equal((await request("/api/snapshot", { token })).status, 200);
  }
  assert.equal((await request("/api/snapshot", { token })).status, 429);
});

test("stored JSON bytes stay within the session budget", async (context) => {
  const { request, pair } = await setup(context);
  const token = await pair();
  const snapshot = {
    ...sample,
    computedStyles: Object.fromEntries(Array.from({ length: 23 }, (_, index) =>
      [`style${index}`, "界".repeat(440)])),
  };
  assert.equal((await request("/api/snapshot", jsonPost(token, snapshot))).status, 201);
  const log = { level: "error", message: "界".repeat(2000), timestamp: Date.now() };
  for (let index = 0; index < 10; index++) {
    assert.equal((await request("/api/diagnostics", jsonPost(token, log))).status, 201);
  }
  const { logs } = await (await request("/api/diagnostics", { token })).json();
  assert.ok(logs.length > 0 && logs.length < 10);
  const retainedBytes = [snapshot, ...logs].reduce((total, entry) =>
    total + Buffer.byteLength(JSON.stringify(entry)), 0);
  assert.ok(retainedBytes <= 64 * 1024);
});

test("DELETE /api/snapshot clears only the caller session snapshot and keeps diagnostics intact", async (context) => {
  const { request, pair } = await setup(context);
  const tabOne = await pair();
  const tabTwo = await pair();

  assert.equal((await request("/api/snapshot", jsonPost(tabOne, sample))).status, 201);
  assert.equal((await request("/api/snapshot", jsonPost(tabTwo, sample))).status, 201);
  const log = { level: "error", message: "Kept diagnostic", timestamp: Date.now() };
  assert.equal((await request("/api/diagnostics", jsonPost(tabOne, log))).status, 201);

  const preflight = await request("/api/snapshot", {
    method: "OPTIONS",
    headers: {
      "Access-Control-Request-Method": "DELETE",
      "Access-Control-Request-Headers": "authorization",
    },
  });
  assert.equal(preflight.status, 204);
  assert.match(preflight.headers.get("access-control-allow-methods") ?? "", /\bDELETE\b/);

  assert.equal((await request("/api/snapshot", { method: "DELETE" })).status, 401);
  assert.equal((await request("/api/diagnostics", { method: "DELETE", token: tabOne })).status, 405);
  assert.equal((await request("/api/snapshot", { method: "DELETE", token: tabOne })).status, 200);

  assert.deepEqual(await (await request("/api/snapshot", { token: tabOne })).json(), { snapshot: null });
  assert.deepEqual(await (await request("/api/snapshot", { token: tabTwo })).json(), { snapshot: sample });
  assert.deepEqual((await (await request("/api/diagnostics", { token: tabOne })).json()).logs, [log]);
});

test("local readToken reads active browser-paired snapshots and diagnostics without Origin, and rejects writes, origins, and expiry", async (context) => {
  context.mock.timers.enable({ apis: ["Date"], now: 0 });
  const readToken = randomBytes(32).toString("base64url");
  const { request, pair, pairingToken } = await setup(context, { readToken, readTokenTtlMs: 90 * 60_000 });

  assert.throws(() => startServer(0, { pairingToken, readToken: pairingToken }), /differ from pairing token/);

  const sessionToken = await pair(appOrigin);
  assert.deepEqual(await (await request("/api/snapshot", { origin: undefined, token: readToken })).json(),
    { snapshot: null });

  assert.equal((await request("/api/snapshot", jsonPost(sessionToken, sample))).status, 201);
  const diagnostic = { level: "error", message: "Reader diagnostic", timestamp: 123 };
  assert.equal((await request("/api/diagnostics", jsonPost(sessionToken, diagnostic))).status, 201);

  // Local reader (no Origin) can read both snapshot and diagnostics.
  const readerSnap = await request("/api/snapshot", { origin: undefined, token: readToken });
  assert.equal(readerSnap.status, 200);
  assert.deepEqual(await readerSnap.json(), { snapshot: sample });
  const readerDiag = await request("/api/diagnostics", { origin: undefined, token: readToken });
  assert.equal(readerDiag.status, 200);
  assert.deepEqual(await readerDiag.json(), { logs: [diagnostic], networkFailures: [] });

  // Reader token cannot write, delete, pair, or be used from ANY browser Origin.
  assert.equal((await request("/api/snapshot", { origin: undefined, ...jsonPost(readToken, sample) })).status, 403);
  assert.equal((await request("/api/diagnostics", { origin: undefined, ...jsonPost(readToken, diagnostic) })).status, 403);
  assert.equal((await request("/api/snapshot", { origin: undefined, method: "DELETE", token: readToken })).status, 403);
  assert.equal((await request("/api/pair", { origin: undefined, method: "POST", token: readToken })).status, 401);
  assert.equal((await request("/api/snapshot", { origin: appOrigin, token: readToken })).status, 403);
  assert.equal((await request("/api/snapshot", { origin: "http://evil.example", token: readToken })).status, 403);
  assert.equal((await request("/api/snapshot", { origin: undefined, token: sessionToken })).status, 401);

  // Clearing snapshot clears what reader receives, without touching diagnostics.
  assert.equal((await request("/api/snapshot", { method: "DELETE", token: sessionToken })).status, 200);
  assert.deepEqual(await (await request("/api/snapshot", { origin: undefined, token: readToken })).json(),
    { snapshot: null });
  assert.deepEqual(await (await request("/api/diagnostics", { origin: undefined, token: readToken })).json(),
    { logs: [diagnostic], networkFailures: [] });

  // After browser session expires (60m), expired session data is no longer returned to reader.
  assert.equal((await request("/api/snapshot", jsonPost(sessionToken, sample))).status, 201);
  context.mock.timers.setTime(61 * 60_000);
  assert.deepEqual(await (await request("/api/snapshot", { origin: undefined, token: readToken })).json(),
    { snapshot: null });

  // After readToken expires (90m), reader receives 401.
  context.mock.timers.setTime(90 * 60_000);
  assert.equal((await request("/api/snapshot", { origin: undefined, token: readToken })).status, 401);
});

test("reader enforces dedicated rate limit independently from browser session", async (context) => {
  const readToken = randomBytes(32).toString("base64url");
  const { request, pair } = await setup(context, { readToken });
  const sessionToken = await pair(appOrigin);
  assert.equal((await request("/api/snapshot", jsonPost(sessionToken, sample))).status, 201);

  for (let index = 0; index < 120; index++) {
    assert.equal((await request("/api/snapshot", { origin: undefined, token: readToken })).status, 200);
  }
  assert.equal((await request("/api/snapshot", { origin: undefined, token: readToken })).status, 429);
  assert.equal((await request("/api/snapshot", { token: sessionToken })).status, 200);
});

test("slow chunked POST /api/snapshot cannot overwrite a newer DELETE /api/snapshot", async (context) => {
  const readToken = randomBytes(32).toString("base64url");
  const { request, pair } = await setup(context, { readToken });
  const sessionToken = await pair(appOrigin);

  const encoder = new TextEncoder();
  let releaseSecondChunk;
  const bodyGate = new Promise((resolve) => { releaseSecondChunk = resolve; });
  const payload = JSON.stringify({ ...sample, htmlTagName: "section" });
  const splitPoint = Math.floor(payload.length / 2);

  const slowStream = new ReadableStream({
    async start(controller) {
      controller.enqueue(encoder.encode(payload.slice(0, splitPoint)));
      await bodyGate;
      controller.enqueue(encoder.encode(payload.slice(splitPoint)));
      controller.close();
    },
  });

  const slowPostPromise = request("/api/snapshot", {
    method: "POST",
    token: sessionToken,
    headers: { "Content-Type": "application/json" },
    body: slowStream,
    duplex: "half",
  });

  // Give the slow POST time to reach readJson() on the server before issuing DELETE.
  await new Promise((resolve) => setTimeout(resolve, 40));
  const deleteRes = await request("/api/snapshot", { method: "DELETE", token: sessionToken });
  assert.equal(deleteRes.status, 200);

  releaseSecondChunk();
  const slowPostRes = await slowPostPromise;
  assert.equal(slowPostRes.status, 201);

  assert.deepEqual(await (await request("/api/snapshot", { origin: undefined, token: readToken })).json(),
    { snapshot: null });
});
