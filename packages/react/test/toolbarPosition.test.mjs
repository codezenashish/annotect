import assert from "node:assert/strict";
import test from "node:test";
import {
  clampToolbarPosition, readToolbarCorner, readToolbarPosition, saveToolbarCorner, saveToolbarPosition,
} from "../dist/toolbarPosition.js";

test("clamps saved positions against the current toolbar size and viewport", () => {
  const position = { right: 250, bottom: 70 };
  assert.deepEqual(clampToolbarPosition(position, 700, 200, 58, 58), position);
  assert.deepEqual(clampToolbarPosition(position, 400, 160, 384, 106), { right: 8, bottom: 46 });
  assert.deepEqual(clampToolbarPosition(position, 50, 50, 58, 58), { right: 0, bottom: 0 });
});

test("stores the corner identity separately so resize and remount retain its anchor", (context) => {
  const saved = new Map();
  globalThis.window = {
    localStorage: { getItem: (key) => saved.get(key), setItem: (key, value) => saved.set(key, value) },
  };
  context.after(() => { delete globalThis.window; });
  assert.equal(readToolbarPosition(), undefined);
  saveToolbarPosition({ right: 31, bottom: 42 });
  saveToolbarCorner("top-left");
  assert.deepEqual(readToolbarPosition(), { right: 31, bottom: 42 });
  assert.equal(readToolbarCorner(), "top-left");
  assert.equal(saved.size, 2);
});

test("malformed or denied storage leaves the toolbar position optional", (context) => {
  globalThis.window = { localStorage: { getItem: () => '{"right":10,"bottom":"42"}' } };
  context.after(() => { delete globalThis.window; });
  assert.equal(readToolbarPosition(), undefined);
  Object.defineProperty(window, "localStorage", { get() { throw new Error("Storage denied"); } });
  assert.equal(readToolbarPosition(), undefined);
  assert.doesNotThrow(() => saveToolbarPosition({ right: 31, bottom: 42 }));
});
