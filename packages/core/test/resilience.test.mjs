import assert from "node:assert/strict";
import test from "node:test";
import { createPageProbeBridge, installConsoleErrorInterceptor, installFetchFailureInterceptor } from "../dist/index.js";

function installBrowser(context, fetch) {
  globalThis.window = { fetch };
  globalThis.document = { baseURI: "http://example.test/" };
  context.after(() => {
    delete globalThis.window;
    delete globalThis.document;
  });
}

test("fetch diagnostics preserve receivers, promises and failures and stop reporting after teardown", async (context) => {
  const failure = new Error("offline");
  let receiver;
  let originalResult;
  function hostFetch(input) {
    receiver = this;
    if (input === "/throw") throw failure;
    originalResult = input === "/offline" ? Promise.reject(failure) : Promise.resolve(new Response("", { status: 500 }));
    return originalResult;
  }
  installBrowser(context, hostFetch);
  const records = [];
  const bridge = { async sendDiagnostic(record) { records.push(record); } };
  const dispose = installFetchFailureInterceptor(bridge);
  context.after(dispose);

  const result = window.fetch("/broken?secret=value#fragment");
  assert.equal(result, originalResult);
  assert.equal(receiver, window);
  assert.equal((await result).status, 500);
  assert.equal(records[0].url, "http://example.test/broken");
  assert.throws(() => window.fetch("/throw"), (error) => error === failure);
  await assert.rejects(window.fetch("/offline"), (error) => error === failure);
  assert.equal(records.length, 2);

  const capturedFetch = window.fetch;
  function replacement(...args) { return capturedFetch.apply(this, args); }
  window.fetch = replacement;
  const pending = window.fetch("/retired");
  dispose();
  assert.equal(window.fetch, replacement);
  await pending;
  assert.equal(records.length, 2);
  const disposeAgain = installFetchFailureInterceptor(bridge);
  context.after(disposeAgain);
  await window.fetch("/new-subscription");
  assert.equal(records.length, 3);
  disposeAgain();
  assert.equal(window.fetch, replacement);
});

test("console diagnostics bound pending deliveries and preserve host behavior", async (context) => {
  const original = console.error;
  const calls = [];
  const receiver = {};
  const returned = {};
  function hostError(...messages) {
    calls.push({ receiver: this, messages });
    return returned;
  }
  console.error = hostError;
  const pending = [];
  const dispose = installConsoleErrorInterceptor({
    sendDiagnostic: () => new Promise((resolve) => pending.push(resolve)),
  });
  context.after(() => {
    dispose();
    console.error = original;
  });

  for (let index = 0; index < 10; index++) {
    assert.equal(console.error.call(receiver, "error", index), returned);
  }
  assert.deepEqual(calls[0], { receiver, messages: ["error", 0] });
  assert.equal(calls.length, 10);
  assert.equal(pending.length, 4);
  pending.shift()();
  await Promise.resolve();
  console.error("available again");
  assert.equal(pending.length, 4);
  dispose();
  assert.equal(console.error, hostError);
  for (const resolve of pending) resolve();
});

test("bridge recovers after a disconnect and pairs again after session rejection without replay", async (context) => {
  const calls = [];
  let outcome = "connected";
  let sessionNumber = 0;
  installBrowser(context, async (request) => {
    const path = new URL(request.url).pathname;
    calls.push(path);
    assert.ok(request.signal);
    if (path === "/api/pair") {
      ++sessionNumber;
      return Response.json({ sessionToken: String(sessionNumber).repeat(43), expiresAt: Date.now() + 60_000 });
    }
    assert.equal(request.headers.get("Authorization"), `Bearer ${String(sessionNumber).repeat(43)}`);
    if (outcome === "offline") throw new Error("offline");
    return new Response("", { status: outcome === "rejected" ? 401 : 201 });
  });
  const bridge = createPageProbeBridge({ pairingToken: "p".repeat(32) });
  const snapshot = { htmlTagName: "button" };
  await bridge.connect();
  outcome = "offline";
  await assert.rejects(bridge.sendSnapshot(snapshot), /Could not reach/);
  outcome = "connected";
  await bridge.sendSnapshot(snapshot);
  outcome = "rejected";
  await assert.rejects(bridge.sendSnapshot(snapshot), /session was rejected/);
  assert.deepEqual(calls, ["/api/pair", "/api/snapshot", "/api/snapshot", "/api/snapshot"]);
  outcome = "connected";
  await bridge.sendSnapshot(snapshot);
  assert.deepEqual(calls.slice(4), ["/api/pair", "/api/snapshot"]);
});

test("unavailable fetch leaves diagnostics optional and returns a bridge connection error", async (context) => {
  installBrowser(context, undefined);
  installFetchFailureInterceptor({})();
  assert.equal(window.fetch, undefined);
  const bridge = createPageProbeBridge({ pairingToken: "p".repeat(32) });
  await assert.rejects(bridge.connect(), /cannot connect/);
});

test("clearSnapshots sends DELETE /api/snapshot when paired and skips when unpaired", async (context) => {
  const requests = [];
  installBrowser(context, async (request) => {
    const url = new URL(request.url);
    requests.push({ method: request.method, path: url.pathname });
    if (url.pathname === "/api/pair") {
      return Response.json({ sessionToken: "s".repeat(43), expiresAt: Date.now() + 60_000 });
    }
    return new Response("", { status: 200 });
  });

  const bridge = createPageProbeBridge({ pairingToken: "p".repeat(32) });
  await bridge.clearSnapshots?.();
  assert.deepEqual(requests, []);

  await bridge.connect();
  await bridge.clearSnapshots?.();
  assert.deepEqual(requests, [
    { method: "POST", path: "/api/pair" },
    { method: "DELETE", path: "/api/snapshot" },
  ]);
});

import { createBridgeSnapshotSynchronizer } from "../dist/index.js";

test("createBridgeSnapshotSynchronizer serializes and coalesces updates without out-of-order overwrites", async () => {
  const pendingWrites = [];
  const operations = [];
  const synchronizer = createBridgeSnapshotSynchronizer({
    sendSnapshot(snapshot) {
      operations.push({ type: "send", tag: snapshot.htmlTagName });
      return new Promise((resolve, reject) => pendingWrites.push({ resolve, reject }));
    },
    clearSnapshots() {
      operations.push({ type: "clear" });
      return new Promise((resolve, reject) => pendingWrites.push({ resolve, reject }));
    },
    async sendDiagnostic() {},
  });

  const snap1 = { htmlTagName: "button", id: "one" };
  const snap2 = { htmlTagName: "a", id: "two" };
  const snap3 = { htmlTagName: "div", id: "three" };

  synchronizer.sync(snap1);
  // Queue #2, #3, and finally delete-to-snap1 while #1 is still in flight.
  synchronizer.sync(snap2);
  synchronizer.sync(snap3);
  synchronizer.sync(snap2);
  assert.equal(operations.length, 1);

  pendingWrites.shift().resolve();
  await Promise.resolve();
  await Promise.resolve();

  // Only the coalesced latest state (snap2) runs after snap1 settles.
  assert.deepEqual(operations, [
    { type: "send", tag: "button" },
    { type: "send", tag: "a" },
  ]);

  pendingWrites.shift().resolve();
  await Promise.resolve();
  await Promise.resolve();

  // Deleting remaining annotations sends a single clearSnapshots().
  synchronizer.sync(null, { clearWhenEmpty: true });
  assert.deepEqual(operations[2], { type: "clear" });
  pendingWrites.shift().resolve();
  await Promise.resolve();
});

test("createBridgeSnapshotSynchronizer resets dedupe on write error, isolates onSuccess errors, and stops after dispose", async () => {
  let failWrite = true;
  let writes = 0;
  const errors = [];
  const callbacks = [];

  const synchronizer = createBridgeSnapshotSynchronizer(
    {
      async sendSnapshot(snapshot) {
        writes++;
        if (failWrite) throw new Error("bridge offline");
        callbacks.push(`wrote:${snapshot.htmlTagName}`);
      },
      async clearSnapshots() {
        writes++;
      },
      async sendDiagnostic() {},
    },
    (error) => errors.push(error),
  );

  const snap1 = { htmlTagName: "button" };
  synchronizer.sync(snap1, { onSuccess: () => callbacks.push("cb-should-not-run") });
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(writes, 1);
  assert.equal(errors.length, 1);
  assert.deepEqual(callbacks, []);

  // Same snapshot reference can be retried after failure; throwing onSuccess is reported without resetting dedupe.
  failWrite = false;
  synchronizer.sync(snap1, {
    onSuccess() {
      callbacks.push("cb-ran");
      throw new Error("callback boom");
    },
  });
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(writes, 2);
  assert.equal(errors.length, 2);
  assert.deepEqual(callbacks, ["wrote:button", "cb-ran"]);

  // Duplicate sync for already-delivered snapshot without force is skipped.
  synchronizer.sync(snap1);
  await Promise.resolve();
  assert.equal(writes, 2);

  // Dispose ignores queued or subsequent syncs cleanly.
  synchronizer.dispose();
  synchronizer.sync({ htmlTagName: "section" }, { force: true });
  await Promise.resolve();
  assert.equal(writes, 2);
});
