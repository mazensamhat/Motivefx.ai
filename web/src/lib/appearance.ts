export const APPEARANCES = ["midnight-rose", "dark-copper", "light-rose", "light-copper"] as const;
export type Appearance = typeof APPEARANCES[number];
export const APPEARANCE_LABELS: Record<Appearance,string> = {"midnight-rose":"Midnight Rose","dark-copper":"Dark Copper","light-rose":"Light Rose","light-copper":"Light Copper"};
const KEY = "motivefx_theme_palette";
const LEGACY_KEY = "motivefx_theme";
const EVENT = "motivefx:appearance-changed";
function valid(value:unknown):value is Appearance { return typeof value==="string"&&APPEARANCES.includes(value as Appearance); }
export function readAppearance(): Appearance {
  if (typeof window === "undefined") return "midnight-rose";
  try {
    const saved = window.localStorage.getItem(KEY);
    if (valid(saved)) return saved;
    return window.localStorage.getItem(LEGACY_KEY)==="light"?"light-rose":"midnight-rose";
  } catch { /* Restricted storage must not break the application. */ }
  return "midnight-rose";
}
export function applyAppearance(theme: Appearance, persist = false) {
  if (typeof document === "undefined"||!valid(theme)) return;
  const mode=theme.startsWith("light-")?"light":"dark";
  document.documentElement.dataset.colorTheme = mode;
  document.documentElement.dataset.palette = theme;
  document.documentElement.style.colorScheme = mode;
  const chrome={"midnight-rose":"#121113","dark-copper":"#15120f","light-rose":"#f8f5f6","light-copper":"#faf7f2"};
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content",chrome[theme]);
  if (persist) { try { localStorage.setItem(KEY, theme);localStorage.setItem(LEGACY_KEY,mode); } catch { /* Use in-memory appearance. */ } }
  window.dispatchEvent(new Event(EVENT));
}
export function initializeAppearance() { applyAppearance(readAppearance()); }
export function appearanceSnapshot(): Appearance {
  if (typeof document === "undefined") return "midnight-rose";
  const value=document.documentElement.dataset.palette;
  return valid(value)?value:"midnight-rose";
}
export function subscribeAppearance(callback: () => void) {
  const storage = (event: StorageEvent) => { if (event.key === KEY || event.key===LEGACY_KEY || event.key === null) applyAppearance(readAppearance()); };
  window.addEventListener(EVENT, callback);
  window.addEventListener("storage", storage);
  return () => { window.removeEventListener(EVENT, callback); window.removeEventListener("storage", storage); };
}
