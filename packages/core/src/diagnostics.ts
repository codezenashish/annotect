import {
  MAX_DIAGNOSTIC_MESSAGE_LENGTH,
  MAX_DIAGNOSTIC_URL_LENGTH,
  type DiagnosticLog,
  type NetworkFailure,
} from "@pageprobe/protocol";
import { isPageProbeBridgeRequest, type PageProbeBridge } from "./bridge.js";

function removeUrlDetails(value: string, base?: string) {
  try {
    const url = new URL(value, base);
    if (url.protocol !== "http:" && url.protocol !== "https:") return undefined;
    url.username = "";
    url.password = "";
    url.search = "";
    url.hash = "";
    return url.href.length <= MAX_DIAGNOSTIC_URL_LENGTH ? url.href : undefined;
  } catch {
    return undefined;
  }
}

type DiagnosticListener = (diagnostic: DiagnosticLog | NetworkFailure) => void;

function createDiagnosticListener(bridge: PageProbeBridge): DiagnosticListener {
  let inFlight = 0;
  return async (diagnostic) => {
    if (inFlight >= 4) return;
    inFlight++;
    try {
      await bridge.sendDiagnostic(diagnostic);
    } catch {
      // Diagnostics must not interrupt the host.
    } finally {
      inFlight--;
    }
  };
}

const consoleSubscribers = new Set<DiagnosticListener>();
let restoreConsole: (() => void) | undefined;

export function installConsoleErrorInterceptor(bridge: PageProbeBridge): () => void {
  if (!consoleSubscribers.size) {
    const original = console.error;
    let active = true;
    const wrapped: typeof console.error = function (this: typeof console, ...messages: unknown[]) {
      const result = original.apply(this, messages);
      if (!active) return result;
      try {
        const message = messages.slice(0, 10).map((item) =>
          typeof item === "string" ? item.slice(0, MAX_DIAGNOSTIC_MESSAGE_LENGTH)
            : item instanceof Error ? item.message.slice(0, MAX_DIAGNOSTIC_MESSAGE_LENGTH)
              : item === null || typeof item !== "object" ? String(item) : "[object]",
        ).join(" ").replace(/https?:\/\/[^\s"'<>]+/gi, (url) => removeUrlDetails(url) ?? "[URL]")
          .slice(0, MAX_DIAGNOSTIC_MESSAGE_LENGTH);
        const diagnostic: DiagnosticLog = { level: "error", message, timestamp: Date.now() };
        for (const subscriber of consoleSubscribers) subscriber(diagnostic);
      } catch {
        // Values logged by the host may have throwing getters.
      }
      return result;
    };
    console.error = wrapped;
    restoreConsole = () => {
      active = false;
      if (console.error === wrapped) console.error = original;
    };
  }

  const subscription = createDiagnosticListener(bridge);
  consoleSubscribers.add(subscription);
  return () => {
    if (consoleSubscribers.delete(subscription) && !consoleSubscribers.size) restoreConsole?.();
  };
}

const fetchSubscribers = new Set<DiagnosticListener>();
let restoreFetch: (() => void) | undefined;

export function installFetchFailureInterceptor(bridge: PageProbeBridge): () => void {
  if (typeof window === "undefined" || typeof window.fetch !== "function") return () => {};
  if (!fetchSubscribers.size) {
    const original = window.fetch;
    let active = true;
    const wrapped: typeof window.fetch = function (this: Window, ...args) {
      const result = original.apply(this, args);
      if (!active) return result;

      function reportFailure(subscribers: DiagnosticListener[], status?: number) {
        try {
          const [input, options] = args;
          const request = typeof Request === "function" && input instanceof Request ? input : undefined;
          const url = removeUrlDetails(request?.url ?? String(input), document.baseURI);
          if (!url) return;
          const method = (options?.method ?? request?.method ?? "GET").toUpperCase();
          const diagnostic: NetworkFailure = {
            url, method, status,
            message: status === undefined ? "Network request failed." : `Request failed with status ${status}.`,
            timestamp: Date.now(),
          };
          for (const subscriber of subscribers) {
            if (fetchSubscribers.has(subscriber)) subscriber(diagnostic);
          }
        } catch {
          // Observing a failure must not change the result of fetch.
        }
      }

      try {
        if (isPageProbeBridgeRequest(args[0])) return result;
        const subscribers = [...fetchSubscribers];
        void result.then(
          (response) => { if (!response.ok && response.type !== "opaque") reportFailure(subscribers, response.status); },
          (error: unknown) => {
            if (!(typeof DOMException === "function" && error instanceof DOMException && error.name === "AbortError")) {
              reportFailure(subscribers);
            }
          },
        ).catch(() => {});
      } catch {
        // Preserve the original result even if a host wrapper cannot be observed.
      }
      return result;
    };
    window.fetch = wrapped;
    restoreFetch = () => {
      active = false;
      if (window.fetch === wrapped) window.fetch = original;
    };
  }

  const subscription = createDiagnosticListener(bridge);
  fetchSubscribers.add(subscription);
  return () => {
    if (fetchSubscribers.delete(subscription) && !fetchSubscribers.size) restoreFetch?.();
  };
}
