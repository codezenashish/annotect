export interface ElementSnapshot {
  htmlTagName: string;
  id?: string;
  cssClassName?: string;
  textContent?: string;
  boundingRect: {
    x: number;
    y: number;
    width: number;
    height: number;
  };

  computedStyles: Record<string, string>;
}

export interface DiagnosticLog {
  level: "error" | "warn";
  message: string;
  timestamp: number;
}

export interface NetworkFailure {
  url: string;
  method: string;
  status?: number;
  message: string;
  timestamp: number;
}
