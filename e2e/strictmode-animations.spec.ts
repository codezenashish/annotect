import { expect, test } from "@playwright/test";

test.describe("Phase 02 — StrictMode animation controller & lifecycle", () => {
  test("StrictMode repeated toggles pause/resume CSS, WAAPI, and video while preserving pre-paused media and listener balance", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const trackedTypes = new Set(["animationstart", "transitionstart", "transitionrun", "play"]);
      const active = new Map<string, Set<EventListenerOrEventListenerObject>>();
      const addCounts: Record<string, number> = {};
      const removeCounts: Record<string, number> = {};

      const origAdd = Document.prototype.addEventListener;
      const origRemove = Document.prototype.removeEventListener;

      Document.prototype.addEventListener = function (
        type: string,
        listener: EventListenerOrEventListenerObject | null,
        options?: boolean | AddEventListenerOptions,
      ) {
        if (listener && trackedTypes.has(type)) {
          if (!active.has(type)) active.set(type, new Set());
          active.get(type)!.add(listener);
          addCounts[type] = (addCounts[type] ?? 0) + 1;
        }
        return origAdd.call(this, type, listener, options);
      };

      Document.prototype.removeEventListener = function (
        type: string,
        listener: EventListenerOrEventListenerObject | null,
        options?: boolean | EventListenerOptions,
      ) {
        if (listener && trackedTypes.has(type)) {
          active.get(type)?.delete(listener);
          removeCounts[type] = (removeCounts[type] ?? 0) + 1;
        }
        return origRemove.call(this, type, listener, options);
      };

      (window as unknown as Record<string, unknown>).__ppListenerStats = () => {
        const snapshot: Record<string, { active: number; added: number; removed: number }> = {};
        for (const type of trackedTypes) {
          snapshot[type] = {
            active: active.get(type)?.size ?? 0,
            added: addCounts[type] ?? 0,
            removed: removeCounts[type] ?? 0,
          };
        }
        return snapshot;
      };
    });

    await page.goto("/");

    await page.evaluate(() => {
      const style = document.createElement("style");
      style.textContent = "@keyframes pp-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }";
      document.head.appendChild(style);

      const cssRunning = document.createElement("div");
      cssRunning.id = "pp-css-running";
      cssRunning.style.cssText = "width:24px;height:24px;animation:pp-spin 2s linear infinite;";

      const cssPrepaused = document.createElement("div");
      cssPrepaused.id = "pp-css-prepaused";
      cssPrepaused.style.cssText = "width:24px;height:24px;animation:pp-spin 2s linear infinite paused;";

      const waapiElRunning = document.createElement("div");
      waapiElRunning.id = "pp-waapi-running";
      const waapiRunning = waapiElRunning.animate(
        [{ opacity: 0.2 }, { opacity: 1 }],
        { duration: 2000, iterations: Infinity },
      );

      const waapiElPrepaused = document.createElement("div");
      waapiElPrepaused.id = "pp-waapi-prepaused";
      const waapiPrepaused = waapiElPrepaused.animate(
        [{ opacity: 0.2 }, { opacity: 1 }],
        { duration: 2000, iterations: Infinity },
      );
      waapiPrepaused.pause();

      function installSimulatedVideo(id: string, initiallyPaused: boolean) {
        const video = document.createElement("video");
        video.id = id;
        let isPaused = initiallyPaused;
        let playCalls = 0;
        let pauseCalls = 0;
        Object.defineProperty(video, "paused", { get: () => isPaused, configurable: true });
        Object.defineProperty(video, "ended", { get: () => false, configurable: true });
        video.pause = () => {
          pauseCalls += 1;
          isPaused = true;
        };
        video.play = () => {
          playCalls += 1;
          isPaused = false;
          return Promise.resolve();
        };
        (video as unknown as Record<string, unknown>).__stats = () => ({ isPaused, playCalls, pauseCalls });
        return video;
      }

      const playingVideo = installSimulatedVideo("pp-video-playing", false);
      const prepausedVideo = installSimulatedVideo("pp-video-prepaused", true);

      document.body.append(cssRunning, cssPrepaused, waapiElRunning, waapiElPrepaused, playingVideo, prepausedVideo);
      (window as unknown as Record<string, unknown>).__waapiRefs = { waapiRunning, waapiPrepaused };
    });

    await page.getByRole("button", { name: "Open PageProbe toolbar" }).click();

    for (let cycle = 1; cycle <= 3; cycle += 1) {
      await page.getByRole("button", { name: "Pause website animations" }).click();
      const resumeBtn = page.getByRole("button", { name: "Resume website animations" });
      await expect(resumeBtn).toHaveAttribute("aria-pressed", "true");

      const pausedSnapshot = await page.evaluate(async () => {
        const refs = (window as unknown as Record<string, { waapiRunning: Animation; waapiPrepaused: Animation }>).__waapiRefs;
        const stats = (window as unknown as Record<string, () => Record<string, { active: number }>>).__ppListenerStats();
        const vPlay = (document.getElementById("pp-video-playing") as unknown as { __stats(): unknown }).__stats();
        const vPre = (document.getElementById("pp-video-prepaused") as unknown as { __stats(): unknown }).__stats();
        const cssRunningEl = document.getElementById("pp-css-running")!;
        const t1 = getComputedStyle(cssRunningEl).transform;
        await new Promise((r) => setTimeout(r, 80));
        const t2 = getComputedStyle(cssRunningEl).transform;
        return {
          cssRunning: cssRunningEl.getAnimations()[0]?.playState,
          cssRunningFrozen: t1 === t2,
          cssPrepaused: document.getElementById("pp-css-prepaused")!.getAnimations()[0]?.playState,
          waapiRunning: refs.waapiRunning.playState,
          waapiPrepaused: refs.waapiPrepaused.playState,
          vPlay,
          vPre,
          stats,
        };
      });

      expect(pausedSnapshot.cssRunning).toBe("paused");
      expect(pausedSnapshot.cssRunningFrozen).toBe(true);
      expect(pausedSnapshot.cssPrepaused).toBe("paused");
      expect(pausedSnapshot.waapiRunning).toBe("paused");
      expect(pausedSnapshot.waapiPrepaused).toBe("paused");
      expect(pausedSnapshot.vPlay).toMatchObject({ isPaused: true, pauseCalls: cycle });
      expect(pausedSnapshot.vPre).toMatchObject({ isPaused: true, pauseCalls: 0, playCalls: 0 });
      expect(pausedSnapshot.stats.animationstart.active).toBe(1);
      expect(pausedSnapshot.stats.transitionstart.active).toBe(1);
      expect(pausedSnapshot.stats.transitionrun.active).toBe(1);
      expect(pausedSnapshot.stats.play.active).toBe(1);

      await resumeBtn.click();
      await expect(page.getByRole("button", { name: "Pause website animations" })).toHaveAttribute("aria-pressed", "false");

      const resumedSnapshot = await page.evaluate(() => {
        const refs = (window as unknown as Record<string, { waapiRunning: Animation; waapiPrepaused: Animation }>).__waapiRefs;
        const stats = (window as unknown as Record<string, () => Record<string, { active: number }>>).__ppListenerStats();
        const vPlay = (document.getElementById("pp-video-playing") as unknown as { __stats(): unknown }).__stats();
        const vPre = (document.getElementById("pp-video-prepaused") as unknown as { __stats(): unknown }).__stats();
        return {
          cssRunning: document.getElementById("pp-css-running")!.getAnimations()[0]?.playState,
          cssPrepaused: document.getElementById("pp-css-prepaused")!.getAnimations()[0]?.playState,
          waapiRunning: refs.waapiRunning.playState,
          waapiPrepaused: refs.waapiPrepaused.playState,
          vPlay,
          vPre,
          stats,
        };
      });

      expect(resumedSnapshot.cssRunning).toBe("running");
      expect(resumedSnapshot.cssPrepaused).toBe("paused");
      expect(resumedSnapshot.waapiRunning).toBe("running");
      expect(resumedSnapshot.waapiPrepaused).toBe("paused");
      expect(resumedSnapshot.vPlay).toMatchObject({ isPaused: false, playCalls: cycle });
      expect(resumedSnapshot.vPre).toMatchObject({ isPaused: true, pauseCalls: 0, playCalls: 0 });
      expect(resumedSnapshot.stats.animationstart.active).toBe(0);
      expect(resumedSnapshot.stats.transitionstart.active).toBe(0);
      expect(resumedSnapshot.stats.transitionrun.active).toBe(0);
      expect(resumedSnapshot.stats.play.active).toBe(0);
    }
  });

  test("StrictMode unmount and remount restores host animation state on teardown and re-enables pause controls", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));

    await page.goto("/");
    await expect(page.locator('[role="group"][aria-label="PageProbe"]')).toHaveCount(1);
    const mounted = await page.evaluate(async () => {
      const style = document.createElement("style");
      style.textContent = "@keyframes pp-remount-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }";
      document.head.appendChild(style);

      const runningTarget = document.createElement("div");
      runningTarget.id = "pp-remount-running";
      runningTarget.style.cssText = "width:20px;height:20px;animation:pp-remount-spin 2s linear infinite;";

      const prePausedTarget = document.createElement("div");
      prePausedTarget.id = "pp-remount-prepaused";
      prePausedTarget.style.cssText = "width:20px;height:20px;animation:pp-remount-spin 2s linear infinite paused;";

      const mountHost = document.createElement("div");
      mountHost.id = "pp-remount-host";
      document.body.append(runningTarget, prePausedTarget, mountHost);

      const [ReactMod, ReactDomClient, DevProbeMod] = await Promise.all([
        import("/node_modules/.vite/deps/react.js"),
        import("/node_modules/.vite/deps/react-dom_client.js"),
        import("/src/DevPageProbe.tsx"),
      ]);
      const React = ReactMod.default ?? ReactMod;
      const createRoot = ReactDomClient.createRoot ?? ReactDomClient.default?.createRoot;
      const DevPageProbe = DevProbeMod.default;

      let root: ReturnType<typeof createRoot> | null = null;
      const mount = () => {
        root = createRoot(mountHost);
        root.render(
          React.createElement(
            React.StrictMode,
            null,
            React.createElement(DevPageProbe, { onSnapshot: () => {}, onGroupSnapshot: () => {} }),
          ),
        );
      };
      const unmount = () => {
        root?.unmount();
        root = null;
      };
      (window as unknown as Record<string, unknown>).__ppMount = mount;
      (window as unknown as Record<string, unknown>).__ppUnmount = unmount;
      mount();
      return true;
    });
    expect(mounted).toBe(true);

    // Target the second mounted toolbar (inside our isolated StrictMode mount's ShadowOverlay portal).
    const remountToolbar = page.locator('[role="group"][aria-label="PageProbe"]').nth(1);
    await remountToolbar.getByRole("button", { name: "Open PageProbe toolbar" }).click();

    await remountToolbar.getByRole("button", { name: "Pause website animations" }).click();
    await expect(remountToolbar.getByRole("button", { name: "Resume website animations" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    const pausedPlayState = await page.evaluate(() => ({
      running: document.getElementById("pp-remount-running")!.getAnimations()[0]?.playState,
      prepaused: document.getElementById("pp-remount-prepaused")!.getAnimations()[0]?.playState,
    }));
    expect(pausedPlayState).toEqual({ running: "paused", prepaused: "paused" });

    // Unmount PageProbe -> must restore host running animation while preserving pre-paused animation.
    await page.evaluate(() => {
      (window as unknown as { __ppUnmount: () => void }).__ppUnmount();
    });
    await expect(page.locator('[role="group"][aria-label="PageProbe"]')).toHaveCount(1);

    const restoredPlayState = await page.evaluate(() => ({
      running: document.getElementById("pp-remount-running")!.getAnimations()[0]?.playState,
      prepaused: document.getElementById("pp-remount-prepaused")!.getAnimations()[0]?.playState,
    }));
    expect(restoredPlayState).toEqual({ running: "running", prepaused: "paused" });

    // Remount PageProbe under StrictMode -> fresh controller works cleanly.
    await page.evaluate(() => {
      (window as unknown as { __ppMount: () => void }).__ppMount();
    });
    await expect(page.locator('[role="group"][aria-label="PageProbe"]')).toHaveCount(2);
    await remountToolbar.getByRole("button", { name: "Open PageProbe toolbar" }).click();
    await remountToolbar.getByRole("button", { name: "Pause website animations" }).click();
    await expect(remountToolbar.getByRole("button", { name: "Resume website animations" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    const repausedState = await page.evaluate(
      () => document.getElementById("pp-remount-running")!.getAnimations()[0]?.playState,
    );
    expect(repausedState).toBe("paused");

    await page.evaluate(() => {
      (window as unknown as { __ppUnmount: () => void }).__ppUnmount();
    });
    expect(pageErrors).toEqual([]);
  });
});
