import assert from "node:assert/strict";
import test from "node:test";
import { createAnimationPauseController } from "../dist/index.js";

function createElement(localName, { attributes = {}, children = [], shadowRoot = null } = {}) {
  const node = {
    localName,
    children,
    shadowRoot,
    isConnected: true,
    parentElement: null,
    assignedSlot: null,
    hasAttribute(name) {
      return Object.hasOwn(attributes, name);
    },
    getRootNode() {
      let current = node;
      while (current.parentElement) current = current.parentElement;
      return current._root ?? globalThis.document ?? current;
    },
    querySelectorAll(selector) {
      if (selector !== "video") return [];
      const found = [];
      const stack = [...node.children];
      while (stack.length) {
        const current = stack.shift();
        if (current.localName === "video") found.push(current);
        stack.push(...(current.children ?? []));
      }
      return found;
    },
  };
  for (const child of children) child.parentElement = node;
  return node;
}

function createAnimation(target, initialPlayState = "running") {
  const anim = {
    effect: { target },
    playState: initialPlayState,
    pauseCalls: 0,
    playCalls: 0,
    pause() {
      anim.pauseCalls += 1;
      anim.playState = "paused";
    },
    play() {
      anim.playCalls += 1;
      anim.playState = "running";
    },
  };
  return anim;
}

function createVideo({ paused = false, ended = false, rejectPlay = false } = {}) {
  const video = createElement("video");
  video.paused = paused;
  video.ended = ended;
  video.pauseCalls = 0;
  video.playCalls = 0;
  video.pause = () => {
    video.pauseCalls += 1;
    video.paused = true;
  };
  video.play = () => {
    video.playCalls += 1;
    if (rejectPlay) return Promise.reject(new Error("NotAllowedError"));
    video.paused = false;
    return Promise.resolve();
  };
  return video;
}

function installEnvironment(context, { rootChildren = [], animations = [] } = {}) {
  const listeners = new Map();
  const body = createElement("body", { children: rootChildren });
  const observers = [];
  let rafCalls = 0;

  class MockMutationObserver {
    constructor(callback) {
      this.callback = callback;
      this.disconnected = false;
      observers.push(this);
    }
    observe() {}
    disconnect() {
      this.disconnected = true;
    }
    trigger(records) {
      if (!this.disconnected) this.callback(records);
    }
  }

  const mockDocument = {
    body,
    documentElement: body,
    getAnimations: () => animations,
    querySelectorAll: (selector) => body.querySelectorAll(selector),
    addEventListener(type, fn, capture) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add({ fn, capture });
    },
    removeEventListener(type, fn) {
      const set = listeners.get(type);
      if (!set) return;
      for (const entry of set) {
        if (entry.fn === fn) set.delete(entry);
      }
    },
    dispatch(type, event) {
      for (const { fn } of listeners.get(type) ?? []) {
        fn(event);
      }
    },
  };

  const globals = {
    document: mockDocument,
    MutationObserver: MockMutationObserver,
    requestAnimationFrame: () => {
      rafCalls += 1;
      return rafCalls;
    },
  };
  Object.assign(globalThis, globals);
  context.after(() => {
    for (const key of Object.keys(globals)) delete globalThis[key];
  });

  return {
    mockDocument,
    listeners,
    observers,
    getRafCalls: () => rafCalls,
  };
}

test("pauses running animations and playing videos while keeping Annotect UI and previously paused media untouched", (context) => {
  const card = createElement("div");
  const annotectButton = createElement("button", { attributes: { "data-annotect-ui": "" } });
  const annotectContainer = createElement("div", {
    attributes: { "data-annotect-ui": "" },
    children: [annotectButton],
  });
  const playingVideo = createVideo({ paused: false });
  const alreadyPausedVideo = createVideo({ paused: true });
  const endedVideo = createVideo({ paused: true, ended: true });

  const runningAnim = createAnimation(card, "running");
  const prePausedAnim = createAnimation(card, "paused");
  const annotectAnim = createAnimation(annotectButton, "running");

  const env = installEnvironment(context, {
    rootChildren: [card, annotectContainer, playingVideo, alreadyPausedVideo, endedVideo],
    animations: [runningAnim, prePausedAnim, annotectAnim],
  });

  const controller = createAnimationPauseController({ includeVideos: true });
  controller.pause();

  assert.equal(runningAnim.playState, "paused");
  assert.equal(prePausedAnim.playCalls, 0);
  assert.equal(prePausedAnim.pauseCalls, 0);
  assert.equal(annotectAnim.playState, "running");
  assert.equal(annotectAnim.pauseCalls, 0);

  assert.equal(playingVideo.paused, true);
  assert.equal(alreadyPausedVideo.pauseCalls, 0);
  assert.equal(endedVideo.pauseCalls, 0);

  // Does not use per-frame requestAnimationFrame polling.
  assert.equal(env.getRafCalls(), 0);
  assert.deepEqual(controller.getState(), {
    paused: true,
    scope: "page",
    includeVideos: true,
    pausedAnimationCount: 1,
    pausedVideoCount: 1,
  });

  // Resuming restores only resources paused by Annotect; previously paused media stays paused.
  controller.resume();
  assert.equal(runningAnim.playState, "running");
  assert.equal(prePausedAnim.playState, "paused");
  assert.equal(prePausedAnim.playCalls, 0);
  assert.equal(playingVideo.paused, false);
  assert.equal(alreadyPausedVideo.paused, true);
  assert.equal(alreadyPausedVideo.playCalls, 0);
  assert.equal(endedVideo.playCalls, 0);

  controller.dispose();
});

test("supports selected-element scope and reconciles when selection or video setting changes", (context) => {
  const insideChild = createElement("span");
  const selectedCard = createElement("section", { children: [insideChild] });
  const outsideCard = createElement("aside");
  const insideVideo = createVideo({ paused: false });
  selectedCard.children.push(insideVideo);
  insideVideo.parentElement = selectedCard;
  const outsideVideo = createVideo({ paused: false });

  const insideAnim = createAnimation(insideChild, "running");
  const outsideAnim = createAnimation(outsideCard, "running");

  installEnvironment(context, {
    rootChildren: [selectedCard, outsideCard, outsideVideo],
    animations: [insideAnim, outsideAnim],
  });

  const controller = createAnimationPauseController({
    initialScope: "selection",
    includeVideos: true,
  });
  controller.setSelectedTargets([selectedCard]);
  controller.pause();

  assert.equal(insideAnim.playState, "paused");
  assert.equal(insideVideo.paused, true);
  assert.equal(outsideAnim.playState, "running");
  assert.equal(outsideVideo.paused, false);

  // Turning off video pausing resumes owned videos without resuming CSS/WAAPI animations.
  controller.setIncludeVideos(false);
  assert.equal(insideVideo.paused, false);
  assert.equal(insideAnim.playState, "paused");

  // Switching selection to outsideCard resumes insideAnim and pauses outsideAnim.
  controller.setSelectedTargets([outsideCard]);
  assert.equal(insideAnim.playState, "running");
  assert.equal(outsideAnim.playState, "paused");

  // Switching to whole-page scope with videos enabled pauses everything eligible.
  controller.setIncludeVideos(true);
  controller.setScope("page");
  assert.equal(insideAnim.playState, "paused");
  assert.equal(outsideAnim.playState, "paused");
  assert.equal(insideVideo.paused, true);
  assert.equal(outsideVideo.paused, true);

  // Teardown restores all owned playback state.
  controller.dispose();
  assert.equal(insideAnim.playState, "running");
  assert.equal(outsideAnim.playState, "running");
  assert.equal(insideVideo.paused, false);
  assert.equal(outsideVideo.paused, false);
});

test("reacts to newly started animations and host mutations via microtasks and cleans up on dispose", async (context) => {
  const hostNode = createElement("div");
  const annotectNode = createElement("div", { attributes: { "data-annotect-ui": "" } });
  const animations = [];
  const rejectingVideo = createVideo({ paused: false, rejectPlay: true });

  const env = installEnvironment(context, {
    rootChildren: [hostNode, annotectNode, rejectingVideo],
    animations,
  });

  const controller = createAnimationPauseController({ includeVideos: true });
  controller.pause();
  assert.equal(rejectingVideo.paused, true);

  // Late-starting animation triggers animationstart event -> reconciled in microtask.
  const lateAnim = createAnimation(hostNode, "running");
  animations.push(lateAnim);
  env.mockDocument.dispatch("animationstart", { target: hostNode, composedPath: () => [hostNode] });
  await Promise.resolve();
  assert.equal(lateAnim.playState, "paused");

  // Annotect-only mutation is ignored; host mutation reconciles another late animation.
  const secondLateAnim = createAnimation(hostNode, "running");
  animations.push(secondLateAnim);
  env.observers[0].trigger([{ target: annotectNode }]);
  await Promise.resolve();
  assert.equal(secondLateAnim.playState, "running");

  env.observers[0].trigger([{ target: hostNode }]);
  await Promise.resolve();
  assert.equal(secondLateAnim.playState, "paused");
  assert.equal(env.getRafCalls(), 0);

  // Dispose restores playback (including swallowing rejected video.play() promises) and removes listeners/observers.
  controller.dispose();
  assert.equal(lateAnim.playState, "running");
  assert.equal(secondLateAnim.playState, "running");
  assert.equal(rejectingVideo.playCalls, 1);
  assert.equal(env.observers[0].disconnected, true);
  for (const set of env.listeners.values()) {
    assert.equal(set.size, 0);
  }
});

test("repeated pause/resume toggles do not duplicate listeners or observers and disposed controller stays inert", (context) => {
  const card = createElement("div");
  const prePausedAnim = createAnimation(card, "paused");
  const runningAnim = createAnimation(card, "running");
  const playingVideo = createVideo({ paused: false });
  const prePausedVideo = createVideo({ paused: true });

  const env = installEnvironment(context, {
    rootChildren: [card, playingVideo, prePausedVideo],
    animations: [runningAnim, prePausedAnim],
  });

  const controller = createAnimationPauseController({ includeVideos: true });
  assert.equal(controller.isDisposed(), false);

  for (let cycle = 0; cycle < 3; cycle += 1) {
    controller.pause();
    assert.equal(runningAnim.playState, "paused");
    assert.equal(prePausedAnim.playState, "paused");
    assert.equal(playingVideo.paused, true);
    assert.equal(prePausedVideo.paused, true);
    assert.equal(env.listeners.get("animationstart")?.size, 1);
    assert.equal(env.listeners.get("transitionstart")?.size, 1);
    assert.equal(env.listeners.get("transitionrun")?.size, 1);
    assert.equal(env.listeners.get("play")?.size, 1);
    assert.equal(env.observers.filter((obs) => !obs.disconnected).length, 1);

    controller.resume();
    assert.equal(runningAnim.playState, "running");
    assert.equal(prePausedAnim.playState, "paused");
    assert.equal(prePausedAnim.playCalls, 0);
    assert.equal(playingVideo.paused, false);
    assert.equal(prePausedVideo.paused, true);
    assert.equal(prePausedVideo.playCalls, 0);
    assert.equal(env.listeners.get("animationstart")?.size ?? 0, 0);
    assert.equal(env.observers.filter((obs) => !obs.disconnected).length, 0);
  }

  let postDisposeCalls = 0;
  controller.dispose();
  assert.equal(controller.isDisposed(), true);

  const unsubscribe = controller.subscribe(() => {
    postDisposeCalls += 1;
  });
  controller.pause();
  controller.setPaused(true);
  controller.setScope("selection");
  controller.setIncludeVideos(false);
  controller.setSelectedTargets([card]);
  controller.refresh();
  unsubscribe();

  assert.equal(controller.isPaused(), false);
  assert.equal(runningAnim.playState, "running");
  assert.equal(postDisposeCalls, 0);
  assert.equal(env.observers.filter((obs) => !obs.disconnected).length, 0);
});

test("selection scope collects animations inside an open ShadowRoot containing a selected target", (context) => {
  const shadowChild = createElement("div");
  const shadowAnim = createAnimation(shadowChild, "running");
  class MockShadowRoot {
    constructor() {
      this.host = null;
    }
    getAnimations() {
      return [shadowAnim];
    }
  }
  const shadowRoot = new MockShadowRoot();
  const host = createElement("custom-card", { shadowRoot });
  shadowRoot.host = host;
  shadowChild.getRootNode = () => shadowRoot;

  globalThis.ShadowRoot = MockShadowRoot;
  context.after(() => {
    delete globalThis.ShadowRoot;
  });

  installEnvironment(context, { rootChildren: [host], animations: [] });
  const controller = createAnimationPauseController({ initialScope: "selection" });
  controller.setSelectedTargets([shadowChild]);
  controller.pause();
  assert.equal(shadowAnim.playState, "paused");

  controller.dispose();
  assert.equal(shadowAnim.playState, "running");
});
