"use client";

import { useTheme } from "next-themes";
import { useId, useSyncExternalStore } from "react";

const subscribe = () => () => {};

export function ThemeSelect() {
  const id = useId();
  const { theme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);

  return (
    <div className="mt-4 flex items-center justify-between gap-2 border-t border-border pt-3 text-xs font-semibold text-muted-foreground">
      <label htmlFor={id}>Theme</label>
      <select
        id={id}
        className="min-h-11 rounded-sm border border-border bg-background px-2 text-sm font-normal text-foreground focus-visible:outline-2 focus-visible:outline-ring md:min-h-8"
        disabled={!mounted}
        value={mounted && (theme === "light" || theme === "dark") ? theme : "system"}
        onChange={(event) => setTheme(event.target.value)}
      >
        <option value="system">System</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </div>
  );
}
