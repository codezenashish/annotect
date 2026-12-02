import assert from "node:assert/strict";
import test from "node:test";
import {
  ANNOTATION_SCHEMA_VERSION,
  PERSISTED_ANNOTATION_KEY_PREFIX,
  SESSION_PERSISTENCE_SCHEMA_VERSION,
  createAnnotationSessionPersistence,
  createAnnotationStore,
  createLiveElementRegistry,
  migratePersistedSession,
  resolveAnnotationTargetState,
  resolveElementReference,
  sanitizeAnnotationForPersistence,
} from "../dist/index.js";

function createMemoryStorage({ quotaLimitKeys, failSet, failGet, failRemove } = {}) {
  const map = new Map();
  return {
    get length() {
      return map.size;
    },
    key(index) {
      return [...map.keys()][index] ?? null;
    },
    getItem(key) {
      if (failGet) throw new Error("Storage read denied");
      return map.get(key) ?? null;
    },
    setItem(key, value) {
      if (failSet) {
        const error = new Error("Quota exceeded");
        error.name = "QuotaExceededError";
        throw error;
      }
      if (quotaLimitKeys !== undefined && !map.has(key) && map.size >= quotaLimitKeys) {
        const error = new Error("DOMException: QuotaExceededError");
        error.name = "QuotaExceededError";
        throw error;
      }
      map.set(key, String(value));
    },
    removeItem(key) {
      if (failRemove) throw new Error("Storage remove denied");
      map.delete(key);
    },
    rawEntries() {
      return new Map(map);
    },
  };
}

function makeAnnotation(overrides = {}) {
  return {
    id: "ann-1",
    number: 1,
    kind: "element",
    comment: "Adjust button alignment",
    elements: [
      {
        refKey: "el-1",
        label: "button.save",
        locator: { selector: "main > button.save", tagName: "button" },
        snapshot: {
          htmlTagName: "button",
          cssClassName: "btn save",
          textContent: "Save changes",
          boundingRect: { x: 10, y: 20, width: 100, height: 36 },
          computedStyles: { display: "inline-flex", color: "rgb(255, 255, 255)" },
        },
      },
    ],
    createdAt: 1000,
    updatedAt: 1000,
    ...overrides,
  };
}

function createMockDomElement(
  localName,
  { id = "", className = "", textContent = "", children = [], isConnected = true, attributes = {} } = {},
) {
  const allAttributes = { ...attributes, ...(className ? { class: className } : {}) };
  return {
    localName,
    id,
    textContent,
    children,
    isConnected,
    parentElement: null,
    ownerDocument: null,
    matches(selector) {
      return selector.split(", ").some((part) => {
        if (part === localName) return true;
        if (part.startsWith("[") && part.endsWith("]")) {
          return Object.hasOwn(allAttributes, part.slice(1, -1));
        }
        return false;
      });
    },
    getAttribute(name) {
      return Object.hasOwn(allAttributes, name) ? allAttributes[name] : null;
    },
  };
}

test("persists annotations across simulated page refresh and scopes by project and session", () => {
  const localStorage = createMemoryStorage();
  const sessionStorageTabA = createMemoryStorage();
  const sessionStorageTabB = createMemoryStorage();
  let now = 10_000;

  const persistenceTabA = createAnnotationSessionPersistence({
    projectId: "http://localhost:5173",
    storage: localStorage,
    sessionStorage: sessionStorageTabA,
    now: () => now,
    createSessionId: () => "tab-a-session",
  });

  const saved = [
    makeAnnotation({ id: "a-1", number: 1, comment: "Keep primary CTA sharp", hidden: true }),
  ];
  const saveResult = persistenceTabA.save(saved);
  assert.equal(saveResult.ok, true);
  assert.equal(saveResult.count, 1);

  // Refresh in the same tab/session reuses sessionStorage sessionId and restores comments.
  now += 5_000;
  const refreshedTabA = createAnnotationSessionPersistence({
    projectId: "http://localhost:5173",
    storage: localStorage,
    sessionStorage: sessionStorageTabA,
    now: () => now,
  });
  assert.equal(refreshedTabA.sessionId, persistenceTabA.sessionId);
  const restored = refreshedTabA.load();
  assert.equal(restored.status, "restored");
  assert.equal(restored.annotations.length, 1);
  assert.equal(restored.annotations[0].comment, "Keep primary CTA sharp");
  assert.equal(restored.annotations[0].hidden, true);

  // A different session or different project is isolated and starts empty.
  const otherSession = createAnnotationSessionPersistence({
    projectId: "http://localhost:5173",
    storage: localStorage,
    sessionStorage: sessionStorageTabB,
    now: () => now,
    createSessionId: () => "tab-b-session",
  });
  assert.equal(otherSession.load().status, "empty");

  const otherProject = createAnnotationSessionPersistence({
    projectId: "http://localhost:3000",
    storage: localStorage,
    sessionStorage: sessionStorageTabA,
    now: () => now,
  });
  assert.equal(otherProject.load().status, "empty");
});

test("supports expiry cleanup and explicit deletion", () => {
  const localStorage = createMemoryStorage();
  const sessionStorage = createMemoryStorage();
  let now = 50_000;

  const persistence = createAnnotationSessionPersistence({
    projectId: "proj-expiry",
    sessionId: "sess-1",
    ttlMs: 10_000,
    storage: localStorage,
    sessionStorage,
    now: () => now,
  });

  persistence.save([makeAnnotation()]);
  assert.equal(persistence.load().status, "restored");

  // Explicit clear deletes the persisted key.
  assert.equal(persistence.clear().ok, true);
  assert.equal(persistence.load().status, "empty");
  assert.equal(localStorage.getItem(persistence.storageKey), null);

  // Saving an empty array deletes the persisted key too.
  persistence.save([makeAnnotation()]);
  assert.ok(localStorage.getItem(persistence.storageKey));
  persistence.save([]);
  assert.equal(localStorage.getItem(persistence.storageKey), null);

  // Expiry deletes stale persisted data on load.
  persistence.save([makeAnnotation()]);
  now += 10_001;
  const expired = persistence.load();
  assert.equal(expired.status, "expired");
  assert.deepEqual(expired.annotations, []);
  assert.equal(localStorage.getItem(persistence.storageKey), null);
});

test("migrates v0 and bare serialized payloads safely and rejects future or corrupt schemas", () => {
  const localStorage = createMemoryStorage();
  const sessionStorage = createMemoryStorage();
  const now = 20_000;

  const persistence = createAnnotationSessionPersistence({
    projectId: "proj-migrate",
    sessionId: "sess-migrate",
    storage: localStorage,
    sessionStorage,
    now: () => now,
  });

  // v0 legacy envelope with legacy kind ("group"), priority ("normal"), string locator, and missing refKey/updatedAt.
  localStorage.setItem(
    persistence.storageKey,
    JSON.stringify({
      schemaVersion: 0,
      projectId: "proj-migrate",
      sessionId: "sess-migrate",
      savedAt: 15_000,
      store: {
        version: 0,
        annotations: [
          {
            id: "legacy-1",
            number: 1,
            kind: "group",
            comment: "Migrated group comment",
            priority: "normal",
            elements: [{ locator: "section.cards > button" }],
            createdAt: 15_000,
          },
        ],
      },
    }),
  );

  const migrated = persistence.load();
  assert.equal(migrated.status, "restored");
  assert.equal(migrated.migrated, true);
  assert.equal(migrated.annotations[0].kind, "area");
  assert.equal(migrated.annotations[0].priority, "medium");
  assert.equal(migrated.annotations[0].updatedAt, 15_000);
  assert.equal(migrated.annotations[0].elements[0].refKey, "legacy-1-1");

  // Rewritten envelope should now be schemaVersion 1.
  const rewritten = JSON.parse(localStorage.getItem(persistence.storageKey));
  assert.equal(rewritten.schemaVersion, SESSION_PERSISTENCE_SCHEMA_VERSION);
  assert.equal(rewritten.store.version, ANNOTATION_SCHEMA_VERSION);

  // Future schema version is rejected without guessing or crashing.
  const futureResult = migratePersistedSession(
    {
      schemaVersion: 99,
      projectId: "proj-migrate",
      sessionId: "sess-migrate",
      savedAt: now,
      expiresAt: now + 50_000,
      store: { version: 1, annotations: [] },
    },
    { expectedProjectId: "proj-migrate", expectedSessionId: "sess-migrate", now: () => now },
  );
  assert.equal(futureResult.ok, false);
  assert.equal(futureResult.status, "incompatible");

  // Corrupt JSON removes broken payload and returns empty safely.
  localStorage.setItem(persistence.storageKey, "{not-valid-json");
  const corrupt = persistence.load();
  assert.equal(corrupt.status, "corrupt");
  assert.deepEqual(corrupt.annotations, []);
  assert.equal(localStorage.getItem(persistence.storageKey), null);
});

test("strips raw DOM references and redacts secrets and sensitive controls before persistence", () => {
  const localStorage = createMemoryStorage();
  const sessionStorage = createMemoryStorage();
  const persistence = createAnnotationSessionPersistence({
    projectId: "proj-secrets",
    sessionId: "sess-secrets",
    storage: localStorage,
    sessionStorage,
  });

  const unsafeRecord = {
    ...makeAnnotation({
      comment: "Fix token=super_secret_123 and Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjMifQ.sig_value_here",
      groupName: "Auth URL https://user:pass@example.com/login?token=leak#frag",
      domNode: { nodeType: 1, tagName: "BUTTON" },
    }),
    elements: [
      {
        refKey: "el-priv",
        label: "input#api_key_field",
        locator: { selector: "form > input#api_key_field", tagName: "input", id: "api_key_field" },
        domRef: { nodeType: 1 },
        snapshot: {
          htmlTagName: "input",
          id: "api_key_field",
          cssClassName: "secret-input",
          textContent: "sk-live_1234567890abcdef1234",
          boundingRect: { x: 0, y: 0, width: 200, height: 32 },
          computedStyles: { color: "rgb(0, 0, 0)" },
        },
      },
    ],
  };

  const sanitized = sanitizeAnnotationForPersistence(unsafeRecord);
  assert.equal("domNode" in sanitized, false);
  assert.equal("domRef" in sanitized.elements[0], false);
  assert.doesNotMatch(sanitized.comment, /super_secret_123/);
  assert.doesNotMatch(sanitized.comment, /sig_value_here/);
  assert.doesNotMatch(sanitized.groupName ?? "", /user:pass|token=leak|#frag/);
  assert.equal(sanitized.elements[0].locator.id, undefined);
  assert.equal(sanitized.elements[0].snapshot?.id, undefined);
  assert.equal(sanitized.elements[0].snapshot?.cssClassName, undefined);
  assert.equal(sanitized.elements[0].snapshot?.textContent, undefined);
  assert.deepEqual(sanitized.elements[0].snapshot?.computedStyles, {});

  persistence.save([unsafeRecord]);
  const storedRaw = localStorage.getItem(persistence.storageKey);
  assert.ok(storedRaw);
  assert.doesNotMatch(storedRaw, /super_secret_123|sig_value_here|domNode|domRef|sk-live_/);
});

test("resolves stale locators without guessing and marks detached or changed elements unresolved", (context) => {
  const stableButton = createMockDomElement("button", {
    className: "btn save",
    textContent: "Save changes",
  });
  const changedClassButton = createMockDomElement("button", {
    className: "btn danger",
    textContent: "Delete item",
  });
  const detachedButton = createMockDomElement("button", {
    className: "btn secondary",
    textContent: "Cancel",
    isConnected: false,
  });
  const leafSameSelectorChangedText = createMockDomElement("span", {
    textContent: "Different label",
  });

  const queryMap = new Map([
    ["main > button.save", [stableButton]],
    ["main > button.secondary", [detachedButton]],
    ["main > span:nth-of-type(1)", [leafSameSelectorChangedText]],
  ]);
  const mockDocument = {
    querySelectorAll: (selector) => queryMap.get(selector) ?? [],
  };

  globalThis.document = mockDocument;
  context.after(() => {
    delete globalThis.document;
  });

  const stableRef = makeAnnotation().elements[0];
  assert.equal(resolveElementReference(stableRef, mockDocument), stableButton);

  // Changing classes or gaining an unexpected ID causes stale resolution to refuse guessing.
  queryMap.set("main > button.save", [changedClassButton]);
  assert.equal(resolveElementReference(stableRef, mockDocument), null);

  changedClassButton.className = "btn save";
  changedClassButton.getAttribute = (name) => (name === "class" ? "btn save" : null);
  changedClassButton.id = "unexpected-new-id";
  assert.equal(resolveElementReference(stableRef, mockDocument), null);

  // Leaf element without ID/class rejects completely changed text content.
  const leafRef = {
    refKey: "el-leaf",
    label: "span",
    locator: { selector: "main > span:nth-of-type(1)", tagName: "span" },
    snapshot: {
      htmlTagName: "span",
      textContent: "Original status",
      boundingRect: { x: 0, y: 0, width: 50, height: 18 },
      computedStyles: {},
    },
  };
  assert.equal(resolveElementReference(leafRef, mockDocument), null);

  // Registry and resolveAnnotationTargetState report resolved vs partial vs unresolved accurately.
  queryMap.set("main > button.save", [stableButton]);
  const registry = createLiveElementRegistry();
  const groupAnnotation = makeAnnotation({
    id: "grp-1",
    kind: "area",
    elements: [
      stableRef,
      {
        refKey: "el-2",
        label: "button.secondary",
        locator: { selector: "main > button.secondary", tagName: "button" },
      },
    ],
  });
  const partialState = resolveAnnotationTargetState(groupAnnotation, registry);
  assert.equal(partialState.status, "partial");
  assert.equal(partialState.resolvedCount, 1);
  assert.equal(partialState.totalCount, 2);
  assert.deepEqual(partialState.missingIndices, [1]);

  stableButton.isConnected = false;
  registry.pruneDisconnected();
  const unresolvedState = resolveAnnotationTargetState(groupAnnotation, registry);
  assert.equal(unresolvedState.status, "unresolved");
  assert.equal(unresolvedState.resolvedCount, 0);
  registry.dispose();
});

test("bounds storage, protects host keys, and handles quota or access errors without crashing", () => {
  let now = 100_000;
  const boundedStorage = createMemoryStorage();
  const sessionStorage = createMemoryStorage();

  // Host application data must never be deleted by Annotect session pruning.
  boundedStorage.setItem("host-app-state", JSON.stringify({ theme: "custom" }));

  // Create old sessions exceeding maxSessions=2 so oldest gets evicted.
  for (let idx = 1; idx <= 3; idx++) {
    const oldSession = createAnnotationSessionPersistence({
      projectId: "proj-bounds",
      sessionId: `old-${idx}`,
      maxSessions: 2,
      storage: boundedStorage,
      sessionStorage,
      now: () => now + idx * 100,
    });
    oldSession.save([makeAnnotation({ id: `old-ann-${idx}`, number: idx })]);
  }
  assert.ok(boundedStorage.getItem("host-app-state"));
  const annotectKeysAfterEviction = [...boundedStorage.rawEntries().keys()].filter((k) =>
    k.startsWith(PERSISTED_ANNOTATION_KEY_PREFIX),
  );
  assert.equal(annotectKeysAfterEviction.length, 2);

  // Quota error recovery evicts other Annotect sessions cleanly and retries; permanent quota failure never throws.
  const quotaStorage = createMemoryStorage({ quotaLimitKeys: 1 });
  quotaStorage.setItem(`${PERSISTED_ANNOTATION_KEY_PREFIX}:proj-q:old`, JSON.stringify({
    schemaVersion: 1,
    projectId: "proj-q",
    sessionId: "old",
    savedAt: 10,
    expiresAt: 999_999,
    store: { version: 1, annotations: [] },
  }));
  const recoverable = createAnnotationSessionPersistence({
    projectId: "proj-q",
    sessionId: "current",
    storage: quotaStorage,
    sessionStorage,
    now: () => now,
  });
  const recoveredWrite = recoverable.save([makeAnnotation()]);
  assert.equal(recoveredWrite.ok, true);

  // Always-throwing QuotaExceededError returns ok:false, quotaExceeded:true without throwing.
  const fullStorage = createMemoryStorage({ failSet: true });
  const nonCrashing = createAnnotationSessionPersistence({
    projectId: "proj-full",
    sessionId: "sess-full",
    storage: fullStorage,
    sessionStorage,
  });
  const store = createAnnotationStore();
  store.add({
    kind: "element",
    comment: "Still works in memory",
    elements: makeAnnotation().elements,
  });
  const quotaFailure = nonCrashing.save(store.getAnnotations());
  assert.equal(quotaFailure.ok, false);
  assert.equal(quotaFailure.quotaExceeded, true);
  assert.match(quotaFailure.reason, /quota/i);

  // Denied storage reads degrade gracefully.
  const deniedStorage = createMemoryStorage({ failGet: true, failSet: true, failRemove: true });
  const denied = createAnnotationSessionPersistence({
    projectId: "proj-denied",
    sessionId: "sess-denied",
    storage: deniedStorage,
    sessionStorage,
  });
  assert.equal(denied.load().status, "unavailable");
  assert.equal(denied.clear().ok, false);
});

test("reload preserves numbering, group/hidden/priority fields, edit/delete/undo/redo, and blocks refKey hijacking on replaced DOM nodes", (context) => {
  const localStorage = createMemoryStorage();
  const sessionStorage = createMemoryStorage();
  const now = 50_000;

  const persistence = createAnnotationSessionPersistence({
    projectId: "proj-reload",
    sessionId: "sess-reload",
    storage: localStorage,
    sessionStorage,
    now: () => now,
  });

  const savedAnnotations = [
    makeAnnotation({
      id: "saved-2",
      number: 2,
      kind: "element",
      comment: "Original header action",
      priority: "high",
      hidden: true,
      elements: [
        {
          refKey: "el-1",
          label: "button.save",
          locator: { selector: "main > button:nth-of-type(1)", tagName: "button" },
          snapshot: {
            htmlTagName: "button",
            cssClassName: "btn save",
            textContent: "Save changes",
            boundingRect: { x: 10, y: 20, width: 100, height: 36 },
            computedStyles: {},
          },
        },
      ],
    }),
    makeAnnotation({
      id: "saved-4",
      number: 4,
      kind: "area",
      groupName: "Footer links",
      comment: "Balance spacing",
      priority: "low",
      elements: [
        {
          refKey: "el-2",
          label: "a.docs",
          locator: { selector: "footer > a.docs", tagName: "a" },
          relativeRect: { x: 0, y: 0, width: 60, height: 20 },
        },
      ],
    }),
  ];
  assert.equal(persistence.save(savedAnnotations).ok, true);

  // Reload in a replaced DOM environment where main > button:nth-of-type(1) is now a different button.
  const replacementButton = createMockDomElement("button", {
    className: "btn danger",
    textContent: "Delete item",
  });
  const footerLink = createMockDomElement("a", {
    className: "docs",
    textContent: "Docs",
  });
  const mockDocument = {
    querySelectorAll: (selector) => {
      if (selector === "main > button:nth-of-type(1)") return [replacementButton];
      if (selector === "footer > a.docs") return [footerLink];
      return [];
    },
  };
  globalThis.document = mockDocument;
  context.after(() => {
    delete globalThis.document;
  });

  const reloaded = persistence.load();
  assert.equal(reloaded.status, "restored");
  const store = createAnnotationStore({ initialAnnotations: reloaded.annotations });
  const registry = createLiveElementRegistry({ initialAnnotations: store.getAnnotations() });

  // Newly created annotation on replacementButton gets a distinct refKey and never hijacks restored "el-1".
  const replacementRef = registry.createElementReference(replacementButton, {
    snapshot: {
      htmlTagName: "button",
      cssClassName: "btn danger",
      textContent: "Delete item",
      boundingRect: { x: 0, y: 0, width: 90, height: 36 },
      computedStyles: {},
    },
  });
  assert.notEqual(replacementRef.refKey, "el-1");

  const nextAdded = store.add({
    kind: "element",
    comment: "New replacement button feedback",
    elements: [replacementRef],
  });
  assert.equal(nextAdded.number, 5);

  // Restored #2 remains unresolved on replaced DOM node, while restored #4 group resolves and new #5 resolves.
  const [restoredTwo, restoredFour, addedFive] = store.getAnnotations();
  assert.equal(restoredTwo.hidden, true);
  assert.equal(restoredFour.groupName, "Footer links");
  assert.equal(restoredFour.priority, "low");
  assert.equal(resolveAnnotationTargetState(restoredTwo, registry).status, "unresolved");
  assert.equal(resolveAnnotationTargetState(restoredFour, registry).status, "resolved");
  assert.equal(resolveAnnotationTargetState(addedFive, registry).status, "resolved");

  // Edit, delete, undo, and redo round-trip after reload preserve non-contiguous numbering and save cleanly.
  store.subscribe((next) => {
    persistence.save(next);
  });
  store.update(restoredFour.id, { comment: "Updated footer spacing", priority: "high" });
  assert.equal(store.getAnnotation(restoredFour.id)?.comment, "Updated footer spacing");
  assert.equal(store.remove(restoredTwo.id), true);
  assert.deepEqual(store.getAnnotations().map((a) => a.number), [4, 5]);

  store.undo();
  assert.deepEqual(store.getAnnotations().map((a) => a.number), [2, 4, 5]);
  store.undo();
  assert.equal(store.getAnnotation(restoredFour.id)?.comment, "Balance spacing");
  store.redo();
  assert.equal(store.getAnnotation(restoredFour.id)?.comment, "Updated footer spacing");

  const finalReload = persistence.load();
  assert.equal(finalReload.status, "restored");
  assert.equal(finalReload.annotations.find((a) => a.id === restoredFour.id)?.comment, "Updated footer spacing");
  registry.dispose();
});
