export function reportFailure(onError: ((error: Error) => void) | undefined, cause: unknown) {
  try {
    onError?.(cause instanceof Error ? cause : new Error("PageProbe encountered an error."));
  } catch {
    // Error reporting must not interrupt the host.
  }
}

export function createCleanupRegistry(onError?: (error: Error) => void) {
  const cleanups: (() => void)[] = [];
  return {
    add(setup: () => (() => void) | undefined) {
      try {
        const cleanup = setup();
        if (cleanup) cleanups.push(cleanup);
      } catch (error) {
        reportFailure(onError, error);
      }
    },
    dispose() {
      while (cleanups.length) {
        try {
          cleanups.pop()!();
        } catch (error) {
          reportFailure(onError, error);
        }
      }
    },
  };
}

export function createResizeObserver(callback: ResizeObserverCallback) {
  try {
    return typeof ResizeObserver === "function" ? new ResizeObserver(callback) : undefined;
  } catch {
    return undefined;
  }
}

export function readMediaQuery(query: string) {
  try {
    return window.matchMedia?.(query);
  } catch {
    return undefined;
  }
}
