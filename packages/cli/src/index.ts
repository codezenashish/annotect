#!/usr/bin/env node
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { pathToFileURL } from "node:url";
import { realpathSync } from "node:fs";
import { BRIDGE_HOST, DEFAULT_SERVER_PORT, MAX_BRIDGE_BODY_BYTES } from "@annotect/protocol";
import { SnapshotStore } from "./store.js";
import { isDiagnosticLog, isElementSnapshot, isNetworkFailure } from "./validation.js";

const DEFAULT_ORIGINS = ["http://localhost:5173", "http://127.0.0.1:5173"];
const PAIRING_LIFETIME_MS = 15 * 60_000;
const SESSION_LIFETIME_MS = 60 * 60_000;
const RATE_WINDOW_MS = 60_000;
const MAX_SESSIONS = 32;
const MAX_PAIR_ATTEMPTS = 30;
const MAX_SESSION_REQUESTS = 120;

interface BridgeOptions {
  pairingToken: string;
  readToken?: string;
  readTokenTtlMs?: number;
  allowedOrigins?: readonly string[];
}

class RateLimit {
  private windowEnd = 0;
  private count = 0;

  allow(now: number, maximum: number) {
    if (now >= this.windowEnd) {
      this.windowEnd = now + RATE_WINDOW_MS;
      this.count = 0;
    }
    if (this.count >= maximum) return false;
    this.count++;
    return true;
  }
}

interface Session {
  origin: string | undefined;
  expiresAt: number;
  store: SnapshotStore;
  requests: RateLimit;
  nextMutationSeq: number;
  lastAppliedSnapshotSeq: number;
}

class RequestError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

function sendJson(response: ServerResponse, status: number, body: unknown) {
  if (response.destroyed) return;
  response.setHeader("Content-Type", "application/json");
  if (status >= 400) response.setHeader("Connection", "close");
  response.writeHead(status);
  response.end(JSON.stringify(body));
}

function readJson(request: IncomingMessage): Promise<unknown> {
  const mediaType = request.headers["content-type"]?.split(";", 1)[0].trim().toLowerCase();
  if (mediaType !== "application/json") {
    throw new RequestError(415, "Expected application/json.");
  }
  if (Number(request.headers["content-length"]) > MAX_BRIDGE_BODY_BYTES) {
    throw new RequestError(413, "Request body too large.");
  }

  return new Promise((resolve, reject) => {
    const buffers: Buffer[] = [];
    let bytes = 0;
    function onData(chunk: Buffer) {
      bytes += chunk.length;
      if (bytes > MAX_BRIDGE_BODY_BYTES) {
        request.pause();
        request.off("data", onData);
        reject(new RequestError(413, "Request body too large."));
        return;
      }
      buffers.push(chunk);
    }
    request.on("data", onData);
    request.once("error", () => reject(new RequestError(400, "Request body could not be read.")));
    request.once("end", () => {
      try {
        resolve(JSON.parse(Buffer.concat(buffers).toString("utf8")) as unknown);
      } catch {
        reject(new RequestError(400, "Request body must contain valid JSON."));
      }
    });
  });
}

function readBearer(request: IncomingMessage): string | undefined {
  return /^Bearer ([A-Za-z0-9_-]{32,128})$/i.exec(request.headers.authorization ?? "")?.[1];
}

function hash(value: string) {
  return createHash("sha256").update(value).digest();
}

function validateOrigins(origins: readonly string[]) {
  return new Set(origins.map((origin) => {
    let url: URL;
    try {
      url = new URL(origin);
    } catch {
      throw new Error("Annotect allowed origins must be valid exact HTTP(S) origins.");
    }
    if (!["http:", "https:"].includes(url.protocol) || url.origin !== origin) {
      throw new Error("Annotect allowed origins must be exact HTTP(S) origins.");
    }
    return origin;
  }));
}

export function resolveServerPort(
  args: readonly string[],
  configuredPort = process.env.ANNOTECT_PORT,
  defaultPort = DEFAULT_SERVER_PORT,
): number {
  let argumentPort: string | undefined;
  for (let index = 0; index < args.length; index++) {
    const argument = args[index];
    if (argument === "--port") argumentPort = args[++index] ?? "";
    else if (argument.startsWith("--port=")) argumentPort = argument.slice("--port=".length);
    else throw new Error(`Unknown Annotect CLI option: ${argument}`);
  }
  const value = argumentPort ?? configuredPort ?? String(defaultPort);
  if (!/^\d+$/.test(value)) throw new Error("Annotect port must be an integer from 1 to 65535.");
  const port = Number(value);
  if (!Number.isSafeInteger(port) || port < 1 || port > 65535) {
    throw new Error("Annotect port must be an integer from 1 to 65535.");
  }
  return port;
}

export function resolveAllowedOrigins(value = process.env.ANNOTECT_ALLOWED_ORIGINS): readonly string[] {
  if (value === undefined || value.trim() === "") return DEFAULT_ORIGINS;
  const origins = value.split(",").map((origin) => origin.trim()).filter(Boolean);
  if (origins.length === 0) return DEFAULT_ORIGINS;
  validateOrigins(origins);
  return origins;
}

export function startServer(
  port = DEFAULT_SERVER_PORT,
  { pairingToken, readToken, readTokenTtlMs = SESSION_LIFETIME_MS, allowedOrigins = DEFAULT_ORIGINS }: BridgeOptions,
): ReturnType<typeof createServer> {
  if (!/^[A-Za-z0-9_-]{32,128}$/.test(pairingToken)) {
    throw new Error("Annotect requires a random pairing token of at least 32 URL-safe characters.");
  }
  if (readToken !== undefined) {
    if (!/^[A-Za-z0-9_-]{32,128}$/.test(readToken)) {
      throw new Error("Annotect requires a random reader token of at least 32 URL-safe characters.");
    }
    if (readToken === pairingToken) {
      throw new Error("Annotect reader token must differ from pairing token.");
    }
    if (!Number.isFinite(readTokenTtlMs) || readTokenTtlMs <= 0) {
      throw new Error("Annotect reader token TTL must be a positive number.");
    }
  }
  const origins = validateOrigins(allowedOrigins);
  const pairingHash = hash(pairingToken);
  const readHash = readToken ? hash(readToken) : undefined;
  const startedAt = Date.now();
  const pairingExpiresAt = startedAt + PAIRING_LIFETIME_MS;
  const readExpiresAt = readHash ? startedAt + readTokenTtlMs : undefined;
  const pairingAttempts = new RateLimit();
  const readerRequests = new RateLimit();
  const sessions = new Map<string, Session>();
  let latestSnapshotSessionKey: string | undefined;
  let latestDiagnosticsSessionKey: string | undefined;
  let nextBridgeSnapshotSeq = 0;
  let lastAppliedBridgeSnapshotSeq = 0;

  const removeExpiredSessions = (now: number) => {
    for (const [token, session] of sessions) {
      if (now >= session.expiresAt) {
        sessions.delete(token);
        if (latestSnapshotSessionKey === token) latestSnapshotSessionKey = undefined;
        if (latestDiagnosticsSessionKey === token) latestDiagnosticsSessionKey = undefined;
      }
    }
  };

  async function handleRequest(request: IncomingMessage, response: ServerResponse) {
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("Vary", "Origin");

    const address = server.address();
    const actualPort = address && typeof address === "object" ? address.port : port;
    const host = request.headers.host;
    if (host !== `${BRIDGE_HOST}:${actualPort}` && host !== `localhost:${actualPort}`) {
      throw new RequestError(400, "Unexpected Host header.");
    }

    const origin = request.headers.origin;
    if (origin !== undefined) {
      if (!origins.has(origin)) throw new RequestError(403, "Origin is not allowed.");
      response.setHeader("Access-Control-Allow-Origin", origin);
    }

    const path = request.url;
    const method = request.method;
    const dataRoute = path === "/api/snapshot" || path === "/api/diagnostics";
    if (!dataRoute && path !== "/api/pair" && path !== "/api/health") {
      throw new RequestError(404, "Route not found.");
    }
    if (!(dataRoute && method === "POST") &&
        (request.headers["transfer-encoding"] || Number(request.headers["content-length"]) > 0)) {
      throw new RequestError(400, "This route does not accept a request body.");
    }

    if (method === "OPTIONS") {
      const requestedMethod = request.headers["access-control-request-method"];
      const allowedMethods = path === "/api/snapshot"
        ? ["GET", "POST", "DELETE"]
        : dataRoute
          ? ["GET", "POST"]
          : [path === "/api/pair" ? "POST" : "GET"];
      const requestedHeaders = (request.headers["access-control-request-headers"] ?? "")
        .split(",").map((header) => header.trim().toLowerCase()).filter(Boolean);
      if (!origin || !requestedMethod || !allowedMethods.includes(requestedMethod) ||
          requestedHeaders.some((header) => header !== "authorization" && header !== "content-type")) {
        throw new RequestError(403, "Preflight is not allowed.");
      }
      response.setHeader("Vary", "Origin, Access-Control-Request-Method, Access-Control-Request-Headers");
      response.setHeader("Access-Control-Allow-Methods", allowedMethods.join(", "));
      response.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
      response.writeHead(204).end();
      return;
    }

    if (path === "/api/health" && method === "GET") {
      sendJson(response, 200, { status: "ok" });
      return;
    }

    const now = Date.now();
    const bearer = readBearer(request);
    if (path === "/api/pair" && method === "POST") {
      if (!pairingAttempts.allow(now, MAX_PAIR_ATTEMPTS)) {
        throw new RequestError(429, "Pairing rate limit reached.");
      }
      if (!bearer || now >= pairingExpiresAt || !timingSafeEqual(hash(bearer), pairingHash)) {
        throw new RequestError(401, "Invalid or expired pairing token.");
      }
      removeExpiredSessions(now);
      if (sessions.size >= MAX_SESSIONS) throw new RequestError(503, "Session limit reached.");
      const sessionToken = randomBytes(32).toString("base64url");
      sessions.set(hash(sessionToken).toString("hex"), {
        origin, expiresAt: now + SESSION_LIFETIME_MS,
        store: new SnapshotStore(), requests: new RateLimit(),
        nextMutationSeq: 0, lastAppliedSnapshotSeq: 0,
      });
      // Pairing has no request payload.
      response.setHeader("Connection", "close");
      sendJson(response, 201, { sessionToken, expiresAt: now + SESSION_LIFETIME_MS });
      return;
    }

    if (!dataRoute || (method !== "GET" && method !== "POST" && !(path === "/api/snapshot" && method === "DELETE"))) {
      throw new RequestError(405, "Method not allowed.");
    }

    const bearerHash = bearer ? hash(bearer) : undefined;
    if (readHash && bearerHash && timingSafeEqual(bearerHash, readHash)) {
      if (origin !== undefined) {
        throw new RequestError(403, "Reader credentials are restricted to local non-browser clients.");
      }
      if (readExpiresAt === undefined || now >= readExpiresAt) {
        throw new RequestError(401, "Invalid or expired reader token.");
      }
      if (method !== "GET") {
        throw new RequestError(403, "Read-only credentials cannot modify bridge data.");
      }
      if (!readerRequests.allow(now, MAX_SESSION_REQUESTS)) {
        throw new RequestError(429, "Reader rate limit reached.");
      }
      removeExpiredSessions(now);
      const activeSession = path === "/api/snapshot"
        ? (latestSnapshotSessionKey ? sessions.get(latestSnapshotSessionKey) : undefined)
        : (latestDiagnosticsSessionKey ? sessions.get(latestDiagnosticsSessionKey) : undefined);
      sendJson(response, 200, path === "/api/snapshot"
        ? { snapshot: activeSession?.store.getSelectedElement() ?? null }
        : (activeSession?.store.getDiagnostics() ?? { logs: [], networkFailures: [] }));
      return;
    }

    const sessionKey = bearerHash?.toString("hex");
    const session = sessionKey ? sessions.get(sessionKey) : undefined;
    if (!session || now >= session.expiresAt || session.origin !== origin) {
      throw new RequestError(401, "Invalid or expired session.");
    }
    if (!session.requests.allow(now, MAX_SESSION_REQUESTS)) {
      throw new RequestError(429, "Session rate limit reached.");
    }

    if (method === "GET") {
      sendJson(response, 200, path === "/api/snapshot"
        ? { snapshot: session.store.getSelectedElement() ?? null }
        : session.store.getDiagnostics());
      return;
    }

    if (method === "DELETE") {
      const mutationSeq = ++session.nextMutationSeq;
      const bridgeSeq = ++nextBridgeSnapshotSeq;
      session.lastAppliedSnapshotSeq = mutationSeq;
      lastAppliedBridgeSnapshotSeq = bridgeSeq;
      session.store.clearSelectedElement();
      latestSnapshotSessionKey = sessionKey;
      sendJson(response, 200, { cleared: true });
      return;
    }

    const mutationSeq = path === "/api/snapshot" ? ++session.nextMutationSeq : 0;
    const bridgeSeq = path === "/api/snapshot" ? ++nextBridgeSnapshotSeq : 0;
    const body = await readJson(request);
    if (Date.now() >= session.expiresAt) throw new RequestError(401, "Session expired.");
    if (path === "/api/snapshot" && isElementSnapshot(body)) {
      if (mutationSeq >= session.lastAppliedSnapshotSeq) {
        session.lastAppliedSnapshotSeq = mutationSeq;
        session.store.saveSelectedElement(body);
      }
      if (bridgeSeq >= lastAppliedBridgeSnapshotSeq) {
        lastAppliedBridgeSnapshotSeq = bridgeSeq;
        latestSnapshotSessionKey = sessionKey;
      }
    } else if (path === "/api/diagnostics" && isDiagnosticLog(body)) {
      session.store.saveDiagnosticLog(body);
      latestDiagnosticsSessionKey = sessionKey;
    } else if (path === "/api/diagnostics" && isNetworkFailure(body)) {
      session.store.saveNetworkFailure(body);
      latestDiagnosticsSessionKey = sessionKey;
    } else {
      throw new RequestError(400, "Invalid Annotect payload.");
    }
    sendJson(response, 201, { saved: true });
  }

  const server = createServer({
    requestTimeout: 10_000,
    headersTimeout: 5_000,
    connectionsCheckingInterval: 1000,
    keepAliveTimeout: 3000,
    maxHeaderSize: 8192,
  }, (request, response) => {
    // An aborted request can emit an error before its body is read.
    request.on("error", () => {});
    void handleRequest(request, response).catch((error: unknown) => {
      if (error instanceof RequestError) sendJson(response, error.status, { error: error.message });
      else sendJson(response, 500, { error: "Annotect could not process the request." });
    });
  });
  server.maxConnections = 64;
  server.setTimeout(10_000, (socket) => socket.destroy());
  const cleanup = setInterval(() => removeExpiredSessions(Date.now()), 1000);
  cleanup.unref();
  server.once("close", () => clearInterval(cleanup));
  server.listen(port, BRIDGE_HOST);
  return server;
}

export function runBridge(args: string[]) {
  let port: number;
  let allowedOrigins: readonly string[];
  try {
    port = resolveServerPort(args);
    allowedOrigins = resolveAllowedOrigins();
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Annotect bridge configuration is invalid.");
    process.exitCode = 1;
    return;
  }

  const pairingToken = randomBytes(32).toString("base64url");
  let readToken = randomBytes(32).toString("base64url");
  while (readToken === pairingToken) {
    readToken = randomBytes(32).toString("base64url");
  }
  const server = startServer(port, { pairingToken, readToken, allowedOrigins: allowedOrigins });
  server.once("error", (error: NodeJS.ErrnoException) => {
    console.error(error.code === "EADDRINUSE"
      ? `Annotect could not start: port ${port} is already in use. Choose another port with --port or ANNOTECT_PORT.`
      : `Annotect could not start: ${error.message}`);
    process.exitCode = 1;
  });
  server.once("listening", () => {
    console.error(`Annotect bridge listening on http://${BRIDGE_HOST}:${port}`);
    console.error(`Pairing token (valid for 15 minutes): ${pairingToken}`);
    console.error(`Reader token (valid for 60 minutes, read-only): ${readToken}`);
  });
}

if (process.argv[1] && pathToFileURL(realpathSync(process.argv[1])).href === import.meta.url) {
  runBridge(process.argv.slice(2));
}
