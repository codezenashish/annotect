import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { createGeometryScheduler, type GeometryScheduler } from "@pageprobe/core";
import { reportFailure } from "./runtimeGuards.js";

const GeometrySchedulerContext = createContext<GeometryScheduler | null>(null);

export function GeometrySchedulerProvider({
  onError,
  children,
}: {
  onError?: (error: Error) => void;
  children: ReactNode;
}) {
  const [scheduler] = useState(() => createGeometryScheduler({
    onError: (cause) => reportFailure(onError, cause),
  }));

  useEffect(() => () => scheduler.dispose(), [scheduler]);

  return (
    <GeometrySchedulerContext.Provider value={scheduler}>
      {children}
    </GeometrySchedulerContext.Provider>
  );
}

export function useGeometryScheduler(): GeometryScheduler {
  const shared = useContext(GeometrySchedulerContext);
  const [fallback] = useState(() => (shared ? null : createGeometryScheduler()));

  useEffect(() => {
    if (!fallback) return;
    return () => fallback.dispose();
  }, [fallback]);

  return shared ?? fallback!;
}
