// Sidebar width as a tiny external store (not React state) so the
// persisted value can be read via useSyncExternalStore - the React-endorsed
// way to read a value from outside React (here: localStorage) without a
// server/client hydration mismatch or a setState-in-effect anti-pattern.

const STORAGE_KEY = "kwellix-sidebar-width";

export const SIDEBAR_MIN = 200;
export const SIDEBAR_MAX = 420;
export const SIDEBAR_DEFAULT = 264;

function clamp(px: number): number {
  return Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, Math.round(px)));
}

let cached: number | null = null;
let listeners: Array<() => void> = [];

function read(): number {
  if (cached === null) {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    cached = stored ? clamp(parseInt(stored, 10)) : SIDEBAR_DEFAULT;
  }
  return cached;
}

export function getSidebarWidthSnapshot(): number {
  return read();
}

export function getSidebarWidthServerSnapshot(): number {
  return SIDEBAR_DEFAULT;
}

export function subscribeToSidebarWidth(callback: () => void): () => void {
  listeners.push(callback);
  return () => {
    listeners = listeners.filter((listener) => listener !== callback);
  };
}

export function setSidebarWidth(px: number): void {
  cached = clamp(px);
  window.localStorage.setItem(STORAGE_KEY, String(cached));
  listeners.forEach((listener) => listener());
}
