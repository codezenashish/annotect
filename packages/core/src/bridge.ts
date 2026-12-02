import {
  BRIDGE_HOST,
  DEFAULT_SERVER_PORT,
  type DiagnosticLog,
  type ElementSnapshot,
  type NetworkFailure,
} from "@annotect/protocol";

export interface AnnotectBridge {
  sendSnapshot(snapshot: ElementSnapshot): Promise<void>;
  sendDiagnostic(diagnostic: DiagnosticLog | NetworkFailure): Promise<void>;
  clearSnapshots?(): Promise<void>;
}

interface BridgeOptions {
  pairingToken: string;
  port?: number;
  endpoint?: string;
}

interface BridgeSession {
  sessionToken: string;
  expiresAt: number;
}

const bridgeRequests = new WeakSet<Request>();
const requestTimeoutMs = 5000;

export function isAnnotectBridgeRequest(input: RequestInfo | URL) {
  return typeof Request === "function" && input instanceof Request && bridgeRequests.has(input);
}

class RejectedBridgeCredentials extends Error {}

function resolveBridgeEndpoint(endpoint: string) {
  const endpointError = "Annotect requires a loopback HTTP endpoint without credentials, a path, query, or fragment.";
  try {
    const url = new URL(endpoint);
    if (url.protocol === "http:" && (url.hostname === "localhost" || url.hostname === BRIDGE_HOST) &&
        !url.username && !url.password && url.href === `${url.origin}/`) {
      return `http://${BRIDGE_HOST}${url.port ? `:${url.port}` : ""}`;
    }
  } catch {
    throw new Error(endpointError);
  }
  throw new Error(endpointError);
}

export function createAnnotectBridge({
  pairingToken,
  port = DEFAULT_SERVER_PORT,
  endpoint,
}: BridgeOptions): AnnotectBridge & { connect(): Promise<void> } {
  if (!/^[A-Za-z0-9_-]{32,128}$/.test(pairingToken)) {
    throw new Error("Enter a valid Annotect pairing token.");
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("Annotect bridge port must be between 1 and 65535.");
  }

  const baseUrl = endpoint === undefined ? `http://${BRIDGE_HOST}:${port}` : resolveBridgeEndpoint(endpoint);
  let session: Promise<BridgeSession> | undefined;
  let nextPairAttemptAt = 0;
  let diagnosticsInFlight = 0;

  async function request<T>(
    method: "POST" | "DELETE",
    path: string,
    token: string,
    readResponse: (response: Response) => T | Promise<T>,
    payload?: object,
  ): Promise<T> {
    if (typeof window === "undefined" || typeof window.fetch !== "function" ||
        typeof Request !== "function" || typeof AbortController !== "function") {
      throw new Error("This browser cannot connect to the Annotect loopback bridge.");
    }
    const controller = new AbortController();
    const requestInit = new Request(baseUrl + path, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(payload && { "Content-Type": "application/json" }),
      },
      body: payload && JSON.stringify(payload),
      credentials: "omit",
      redirect: "error",
      cache: "no-store",
      referrerPolicy: "no-referrer",
      signal: controller.signal,
    });
    bridgeRequests.add(requestInit);
    const timeout = setTimeout(() => controller.abort(), requestTimeoutMs);
    try {
      let response: Response;
      try {
        response = await window.fetch(requestInit);
      } catch {
        throw new Error("Could not reach the Annotect loopback bridge.");
      }
      if (!response.ok) {
        if (response.status === 401) {
          throw new RejectedBridgeCredentials("Annotect pairing token or session was rejected. Pair again with a valid token.");
        }
        throw new Error(`Annotect bridge rejected the request (HTTP ${response.status}).`);
      }
      return await readResponse(response);
    } finally {
      clearTimeout(timeout);
    }
  }

  function pair() {
    if (session) return session;
    if (Date.now() < nextPairAttemptAt) {
      return Promise.reject(new Error("Wait briefly before retrying Annotect pairing."));
    }
    session = request("POST", "/api/pair", pairingToken, async (response) => {
      const result: Partial<BridgeSession> = await response.json();
      if (!result || typeof result.sessionToken !== "string" ||
          !/^[A-Za-z0-9_-]{43}$/.test(result.sessionToken) ||
          typeof result.expiresAt !== "number" || !Number.isFinite(result.expiresAt)) {
        throw new Error("Invalid Annotect pairing response.");
      }
      return { sessionToken: result.sessionToken, expiresAt: result.expiresAt };
    }).catch((error: unknown) => {
      session = undefined;
      nextPairAttemptAt = Date.now() + 2000;
      throw error;
    });
    return session;
  }

  async function send(method: "POST" | "DELETE", path: string, payload?: object) {
    const currentSession = pair();
    const { sessionToken, expiresAt } = await currentSession;
    if (Date.now() >= expiresAt) {
      if (session === currentSession) session = undefined;
      throw new Error("Annotect session expired. Pair again with a valid token.");
    }
    try {
      await request(method, path, sessionToken, () => undefined, payload);
    } catch (error) {
      if (error instanceof RejectedBridgeCredentials && session === currentSession) session = undefined;
      throw error;
    }
  }

  return {
    async connect() {
      await pair();
    },
    sendSnapshot: (snapshot) => send("POST", "/api/snapshot", snapshot),
    async sendDiagnostic(diagnostic) {
      if (diagnosticsInFlight >= 4) return;
      diagnosticsInFlight++;
      try {
        await send("POST", "/api/diagnostics", diagnostic);
      } finally {
        diagnosticsInFlight--;
      }
    },
    async clearSnapshots() {
      if (!session) return;
      await send("DELETE", "/api/snapshot");
    },
  };
}

export interface BridgeSnapshotSyncOptions {
  readonly force?: boolean;
  readonly clearWhenEmpty?: boolean;
  readonly onSuccess?: () => void;
}

export interface BridgeSnapshotSynchronizer {
  sync(snapshot: ElementSnapshot | null, options?: BridgeSnapshotSyncOptions): void;
  dispose(): void;
}

/**
 * Serializes and coalesces snapshot updates/clears over an async bridge so out-of-order
 * completions never overwrite newer annotation state and error recovery stays clean.
 */
export function createBridgeSnapshotSynchronizer(
  bridge: AnnotectBridge,
  onError?: (error: unknown) => void,
): BridgeSnapshotSynchronizer {
  let disposed = false;
  let inFlight = false;
  let hasPending = false;
  let pendingSnapshot: ElementSnapshot | null = null;
  let pendingOnSuccess: (() => void) | undefined;
  let lastRequestedSnapshot: ElementSnapshot | null | undefined;

  async function drain() {
    inFlight = true;
    try {
      while (!disposed && hasPending) {
        const nextSnapshot = pendingSnapshot;
        const nextOnSuccess = pendingOnSuccess;
        hasPending = false;
        pendingSnapshot = null;
        pendingOnSuccess = undefined;

        let writeSucceeded = false;
        try {
          if (nextSnapshot === null) {
            await bridge.clearSnapshots?.();
          } else {
            await bridge.sendSnapshot(nextSnapshot);
          }
          writeSucceeded = true;
        } catch (error: unknown) {
          if (!hasPending && lastRequestedSnapshot === nextSnapshot) {
            lastRequestedSnapshot = undefined;
          }
          if (!disposed) {
            onError?.(error);
          }
        }
        if (writeSucceeded && !disposed && nextOnSuccess) {
          try {
            nextOnSuccess();
          } catch (error: unknown) {
            if (!disposed) {
              onError?.(error);
            }
          }
        }
      }
    } finally {
      inFlight = false;
    }
  }

  return {
    sync(snapshot, options = {}) {
      if (disposed) return;
      const { force = false, clearWhenEmpty = false, onSuccess } = options;

      if (snapshot === null) {
        if (!clearWhenEmpty && lastRequestedSnapshot === undefined && !hasPending && !inFlight) {
          return;
        }
        if (!force && lastRequestedSnapshot === null) {
          return;
        }
      } else if (!force && lastRequestedSnapshot === snapshot) {
        return;
      }

      lastRequestedSnapshot = snapshot;
      pendingSnapshot = snapshot;
      pendingOnSuccess = onSuccess;
      hasPending = true;

      if (!inFlight) {
        void drain();
      }
    },
    dispose() {
      disposed = true;
      hasPending = false;
      pendingSnapshot = null;
      pendingOnSuccess = undefined;
    },
  };
}
