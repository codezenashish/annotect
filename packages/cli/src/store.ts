import {
  MAX_CONSOLE_LOG_ENTRIES,
  MAX_NETWORK_FAILURE_ENTRIES,
  type DiagnosticLog,
  type ElementSnapshot,
  type NetworkFailure,
} from "@pageprobe/protocol";

const MAX_SESSION_PAYLOAD_BYTES = 64 * 1024;

type DiagnosticEntry = { bytes: number } & (
  | { kind: "log"; value: DiagnosticLog }
  | { kind: "network"; value: NetworkFailure }
);

function jsonBytes(value: object) {
  return Buffer.byteLength(JSON.stringify(value));
}

export class SnapshotStore {
  private snapshot: ElementSnapshot | undefined;
  private snapshotBytes = 0;
  private readonly entries: DiagnosticEntry[] = [];
  private diagnosticBytes = 0;

  saveSelectedElement(snapshot: ElementSnapshot): void {
    this.snapshot = snapshot;
    this.snapshotBytes = jsonBytes(snapshot);
    this.trimToBudget();
  }

  getSelectedElement(): ElementSnapshot | undefined {
    return this.snapshot;
  }

  clearSelectedElement(): void {
    this.snapshot = undefined;
    this.snapshotBytes = 0;
  }

  saveDiagnosticLog(log: DiagnosticLog): void {
    this.appendDiagnostic({ kind: "log", value: log, bytes: jsonBytes(log) });
  }

  saveNetworkFailure(failure: NetworkFailure): void {
    this.appendDiagnostic({ kind: "network", value: failure, bytes: jsonBytes(failure) });
  }

  getDiagnostics() {
    const logs: DiagnosticLog[] = [];
    const networkFailures: NetworkFailure[] = [];
    for (const entry of this.entries) {
      if (entry.kind === "log") logs.push(entry.value);
      else networkFailures.push(entry.value);
    }
    return { logs, networkFailures };
  }

  private appendDiagnostic(entry: DiagnosticEntry) {
    const limit = entry.kind === "log" ? MAX_CONSOLE_LOG_ENTRIES : MAX_NETWORK_FAILURE_ENTRIES;
    const matching = this.entries.filter(({ kind }) => kind === entry.kind);
    if (matching.length >= limit) this.removeDiagnostic(this.entries.indexOf(matching[0]));
    this.entries.push(entry);
    this.diagnosticBytes += entry.bytes;
    this.trimToBudget();
  }

  private trimToBudget() {
    while (this.entries.length && this.snapshotBytes + this.diagnosticBytes > MAX_SESSION_PAYLOAD_BYTES) {
      this.removeDiagnostic(0);
    }
  }

  private removeDiagnostic(index: number) {
    const [removed] = this.entries.splice(index, 1);
    this.diagnosticBytes -= removed.bytes;
  }
}
